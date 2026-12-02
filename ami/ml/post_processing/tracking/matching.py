"""Pure matching rules that decide which detections in neighbouring captures are the same insect.

Nothing here touches Django or the database. Detections are passed as ``(id, bbox)`` pairs and
links come back as ``(id, next_id, cost)`` tuples, so the rules can be tested without models.
How detections look is passed separately, as an ``Appearance`` keyed by detection id.
"""

import dataclasses
import datetime
import math
import typing
from collections.abc import Mapping, Sequence

import numpy as np

from .config import TrackingConfig

BBox = Sequence[float]
Link = tuple[int, int, float]


@dataclasses.dataclass(frozen=True)
class TopLabel:
    """A detection's best label from one classifier, with the ids of that taxon's ancestors."""

    taxon_id: int
    score: float
    ancestor_ids: frozenset[int] = frozenset()


@dataclasses.dataclass(frozen=True)
class Appearance:
    """What is known about how detections look, keyed by detection id. A detection may be missing from either."""

    vectors: Mapping[int, Sequence[float]] = dataclasses.field(default_factory=dict)
    labels: Mapping[int, TopLabel] = dataclasses.field(default_factory=dict)


def as_float_array(vector: typing.Any) -> np.ndarray:
    """A feature vector as a float numpy array, whatever form the database driver returned it in.

    The ``pgvector`` package returns its own ``HalfVector``, ``Vector`` or ``SparseVector`` objects,
    which numpy cannot convert directly, so their ``to_numpy()`` is used. Lists and arrays pass through.
    """
    to_numpy = getattr(vector, "to_numpy", None)
    if callable(to_numpy):
        vector = to_numpy()
    return np.asarray(vector, dtype=float)


def cosine_similarity(v1: typing.Any, v2: typing.Any) -> float:
    """Cosine similarity of two feature vectors, limited to 0..1."""
    a = as_float_array(v1)
    b = as_float_array(v2)
    if a.shape != b.shape:
        # Vectors of different lengths come from different extractors and are not comparable.
        raise ValueError(f"Cannot compare vectors of shapes {a.shape} and {b.shape}")
    norm = float(np.linalg.norm(a) * np.linalg.norm(b))
    return float(np.clip(np.dot(a, b) / norm, 0.0, 1.0)) if norm > 0 else 0.0


def labels_conflict(first: TopLabel | None, second: TopLabel | None, min_score: float) -> bool:
    """Do two confident labels name unrelated taxa? A missing or low-scoring label never conflicts."""
    if first is None or second is None or first.score < min_score or second.score < min_score:
        return False
    if first.taxon_id == second.taxon_id:
        return False
    return first.taxon_id not in second.ancestor_ids and second.taxon_id not in first.ancestor_ids


def crowding_multiplier(detection_count: int, config: TrackingConfig) -> float:
    """How much the distance term grows on a crowded capture; 1.0 when the scaling is off."""
    if config.crowding_reference_count is None:
        return 1.0
    return max(1.0, math.log1p(detection_count) / math.log1p(config.crowding_reference_count))


def iou(bb1, bb2) -> float:
    xA = max(bb1[0], bb2[0])
    yA = max(bb1[1], bb2[1])
    xB = min(bb1[2], bb2[2])
    yB = min(bb1[3], bb2[3])
    inter = max(0, xB - xA + 1) * max(0, yB - yA + 1)
    area1 = (bb1[2] - bb1[0] + 1) * (bb1[3] - bb1[1] + 1)
    area2 = (bb2[2] - bb2[0] + 1) * (bb2[3] - bb2[1] + 1)
    union = area1 + area2 - inter
    return inter / union if union > 0 else 0.0


def box_ratio(bb1, bb2) -> float:
    area1 = (bb1[2] - bb1[0] + 1) * (bb1[3] - bb1[1] + 1)
    area2 = (bb2[2] - bb2[0] + 1) * (bb2[3] - bb2[1] + 1)
    return min(area1, area2) / max(area1, area2)


def distance_ratio(bb1, bb2, img_diag: float) -> float:
    cx1 = (bb1[0] + bb1[2]) / 2
    cy1 = (bb1[1] + bb1[3]) / 2
    cx2 = (bb2[0] + bb2[2]) / 2
    cy2 = (bb2[1] + bb2[3]) / 2
    dist = math.sqrt((cx2 - cx1) ** 2 + (cy2 - cy1) ** 2)
    return dist / img_diag if img_diag > 0 else 1.0


def image_diagonal(width: int, height: int) -> int:
    return int(math.ceil(math.sqrt(width**2 + height**2)))


def pair_cost(
    bb1,
    bb2,
    diag: float,
    config: TrackingConfig,
    *,
    similarity: float | None = None,
    unrelated_labels: bool = False,
    detection_count: int = 0,
) -> float | None:
    """Matching cost between two detections; lower means more likely the same insect.

    Returns None when the pair fails an enabled limit, so it is never a candidate however
    low its cost. ``similarity`` is the cosine similarity of the two feature vectors, or None when
    either detection has no vector; the pair is then compared on its boxes alone and the similarity
    limit does not apply. ``detection_count`` is the larger number of detections in the two captures.
    """
    overlap = iou(bb1, bb2)
    size_ratio = box_ratio(bb1, bb2)
    distance = distance_ratio(bb1, bb2, diag)
    if config.min_iou is not None and overlap < config.min_iou:
        return None
    if config.min_size_ratio is not None and size_ratio < config.min_size_ratio:
        return None
    if config.max_distance is not None and distance > config.max_distance:
        return None
    if (
        similarity is not None
        and config.appearance_min_similarity is not None
        and similarity < config.appearance_min_similarity
    ):
        return None
    cost = (
        config.iou_weight * (1 - overlap)
        + config.size_weight * (1 - size_ratio)
        + config.distance_weight * crowding_multiplier(detection_count, config) * distance
    )
    if similarity is not None:
        cost += config.appearance_weight * (1 - similarity)
    if unrelated_labels:
        cost += config.species_conflict_penalty
    return cost


def captures_too_far_apart(
    first: datetime.datetime | None, second: datetime.datetime | None, config: TrackingConfig
) -> bool:
    """Is the gap between two capture times over the interval limit? A missing timestamp counts as too far."""
    if config.max_capture_interval_seconds is None:
        return False
    if first is None or second is None:
        return True
    return abs((second - first).total_seconds()) > config.max_capture_interval_seconds


def select_links(
    current_detections: Sequence[tuple[int, BBox]],
    next_detections: Sequence[tuple[int, BBox]],
    diag: float,
    config: TrackingConfig,
    appearance: Appearance | None = None,
    detection_count: int | None = None,
) -> list[Link]:
    """The links to make between two adjacent captures, lowest cost first.

    Each detection is an ``(id, bbox)`` pair. A pair is a candidate when it passes every enabled limit
    and its cost is below the cutoff. Candidates are taken lowest cost first, and each detection is
    linked at most once on either side. ``appearance`` adds the feature vectors and labels to compare;
    ``detection_count`` is the larger number of detections in the two captures, and defaults to the
    larger of the two lists given.
    """
    appearance = appearance or Appearance()
    if detection_count is None:
        detection_count = max(len(current_detections), len(next_detections))
    candidates: list[Link] = []
    for det_id, det_box in current_detections:
        vector, label = appearance.vectors.get(det_id), appearance.labels.get(det_id)
        for next_id, next_box in next_detections:
            next_vector = appearance.vectors.get(next_id)
            cost = pair_cost(
                det_box,
                next_box,
                diag,
                config,
                similarity=(None if vector is None or next_vector is None else cosine_similarity(vector, next_vector)),
                unrelated_labels=labels_conflict(
                    label, appearance.labels.get(next_id), config.species_conflict_min_score
                ),
                detection_count=detection_count,
            )
            if cost is not None and cost < config.cost_threshold:
                candidates.append((det_id, next_id, cost))

    # Secondary keys keep tied costs deterministic across runs.
    candidates.sort(key=lambda x: (x[2], x[0], x[1]))

    claimed_current: set[int] = set()
    claimed_next: set[int] = set()
    links: list[Link] = []
    for det_id, next_id, cost in candidates:
        if det_id in claimed_current or next_id in claimed_next:
            continue
        claimed_current.add(det_id)
        claimed_next.add(next_id)
        links.append((det_id, next_id, cost))
    return links
