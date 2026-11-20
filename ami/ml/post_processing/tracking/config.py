"""Settings for a tracking run: which sessions to track and how detections are matched.

This module uses pydantic only and has no Django imports, so it can be used and tested without a database.
"""

import pydantic

from ami.base.model_references import model_reference

# The defaults are the setting that was reviewed by eye against expert-confirmed tracks on captures about
# 20 s apart: equal weights for overlap, size and distance, a cutoff of 0.9, and the appearance terms below.
# The appearance terms only act when a feature extractor or a species classifier is chosen. See #1469.
COST_NOTE = (
    "The defaults were reviewed against expert-confirmed tracks on captures taken about 20 seconds apart. "
    "Check the results on projects that capture less often."
)


class TrackingConfig(pydantic.BaseModel):
    """Scope and tunables for a tracking run.

    Scope: exactly one of ``source_image_collection_id`` or ``event_ids`` says
    which sessions to track. A capture set is the bulk path; an explicit event
    list is what the Events admin page sends.

    The matching cost between two detections in consecutive captures is
    ``iou_weight * (1 - IoU) + size_weight * (1 - size ratio) + distance_weight * (distance / diagonal)``.
    Two detections are linked only when the cost is below ``cost_threshold`` and
    every enabled limit passes. The field titles and descriptions are the help text
    shown on the admin form.

    Appearance is optional. With ``feature_extraction_algorithm_id`` set, the cost also adds
    ``appearance_weight * (1 - cosine similarity)`` of the two detections' stored feature vectors, and
    ``appearance_min_similarity`` refuses pairs that look too different. A pair in which a detection
    has no vector is compared on its boxes alone. ``species_label_algorithm_id`` with
    ``species_conflict_penalty`` adds a fixed cost when two confident labels name unrelated taxa, and
    ``crowding_reference_count`` raises the distance term on crowded captures.
    """

    source_image_collection_id: int | None = model_reference(
        "capture_set",
        None,
        title="Capture set",
        description=(
            "Track the sessions that contain captures from this set. Every processed capture of those "
            "sessions is tracked, not only the captures in the set, because a chain needs the captures "
            "between its detections."
        ),
    )
    event_ids: list[int] = model_reference("session", [], title="Sessions")
    detection_algorithm_id: int | None = model_reference(
        "algorithm",
        None,
        title="Detector",
        description=(
            "Compare only the detections from this detection algorithm (its id). Leave blank to use the only detector "
            "in each session; a session with detections from more than one detector is then skipped, because "
            "two detectors find the same insect twice."
        ),
    )

    cost_threshold: float = pydantic.Field(
        0.9,
        title="Cost cutoff",
        ge=0,
        description=(
            "Two detections in neighbouring captures are only linked when their matching cost is below this "
            "value. The cost adds up how little the boxes overlap, how different their sizes are, and how far "
            "apart their centres are. Lower values link fewer detections and make fewer mistakes. " + COST_NOTE
        ),
    )
    iou_weight: float = pydantic.Field(
        1.0,
        title="Overlap weight",
        ge=0,
        description=(
            "How strongly poor overlap between two boxes raises the cost. 0 ignores overlap. A higher value "
            "keeps apart two insects when one leaves and another lands on almost the same spot. " + COST_NOTE
        ),
    )
    size_weight: float = pydantic.Field(
        1.0,
        title="Size weight",
        ge=0,
        description=("How strongly a difference in box area raises the cost. 0 ignores size. " + COST_NOTE),
    )
    distance_weight: float = pydantic.Field(
        1.0,
        title="Distance weight",
        ge=0,
        description=(
            "How strongly the distance between box centres, measured as a share of the image diagonal, "
            "raises the cost. 0 ignores distance. " + COST_NOTE
        ),
    )

    feature_extraction_algorithm_id: int | None = model_reference(
        "algorithm",
        None,
        title="Feature extractor",
        description=(
            "Compare how two detections look, with the feature vectors this algorithm (its id) stored for them. "
            "Leave blank to compare boxes only. A detection without a vector is compared on its box alone."
        ),
    )
    appearance_weight: float = pydantic.Field(
        1.0,
        title="Appearance weight",
        ge=0,
        description=(
            "How strongly a difference in appearance raises the cost. The appearance term is 1 minus the "
            "cosine similarity of the two feature vectors. Used only when a feature extractor is chosen."
        ),
    )
    appearance_min_similarity: float | None = pydantic.Field(
        0.47,
        title="Minimum similarity",
        ge=0,
        le=1,
        description=(
            "Never link two detections whose feature vectors are less similar than this (0 to 1, where 1 is "
            "identical). Leave blank for no limit. Used only when a feature extractor is chosen."
        ),
    )
    species_label_algorithm_id: int | None = model_reference(
        "algorithm",
        None,
        title="Species classifier",
        description=(
            "Read each detection's best label from this classifier (its id) to check whether two detections "
            "were named as unrelated taxa. Leave blank to skip the check."
        ),
    )
    species_conflict_penalty: float = pydantic.Field(
        0.5,
        title="Penalty for unrelated labels",
        ge=0,
        description=(
            "Added to the cost when the two detections' best labels name unrelated taxa and both labels score "
            "at least the minimum label score. Two labels are related when they name the same taxon or one is "
            "an ancestor of the other. 0 turns the check off."
        ),
    )
    species_conflict_min_score: float = pydantic.Field(
        0.2,
        title="Minimum label score",
        ge=0,
        le=1,
        description="A label below this score is too uncertain to count in the check for unrelated labels.",
    )
    crowding_reference_count: int | None = pydantic.Field(
        5,
        title="Crowding reference count",
        gt=0,
        description=(
            "Raise the distance term on crowded captures, where a near neighbour is more likely to be a "
            "different insect. The term is multiplied by log(1 + n) / log(1 + this count), never by less than "
            "1, where n is the larger number of detections in the two captures. Leave blank for no scaling."
        ),
    )

    min_iou: float | None = pydantic.Field(
        None,
        title="Minimum overlap",
        ge=0,
        le=1,
        description=(
            "Never link two detections whose boxes overlap by less than this (0 to 1, where 1 is identical "
            "boxes). Leave blank for no limit."
        ),
    )
    min_size_ratio: float | None = pydantic.Field(
        None,
        title="Minimum size ratio",
        ge=0,
        le=1,
        description=(
            "Never link two detections when the smaller box has less than this share of the area of the larger "
            "one (0 to 1). Leave blank for no limit."
        ),
    )
    max_distance: float | None = pydantic.Field(
        None,
        title="Maximum distance",
        ge=0,
        description=(
            "Never link two detections whose box centres are further apart than this share of the image "
            "diagonal (for example 0.1 is ten percent). Leave blank for no limit."
        ),
    )
    max_capture_interval_seconds: float | None = pydantic.Field(
        None,
        title="Maximum time between captures",
        gt=0,
        description=(
            "Never link detections in two neighbouring captures taken further apart than this many seconds. "
            "Leave blank for no limit."
        ),
    )

    skip_if_human_identifications: bool = pydantic.Field(
        False,
        title="Skip sessions with human identifications",
        description=(
            "Leave a session alone when someone has already identified one of its occurrences. Turned off, a run "
            "keeps an identified occurrence when it merges others into it, and never joins two occurrences whose "
            "identifications name different taxa."
        ),
    )
    require_fresh_event: bool = pydantic.Field(
        True,
        title="Only track sessions that have not been tracked",
        description=(
            "Skip a session when any of its detections is already linked to a next one. Turned off, a run "
            "adds links between detections that have none and merges the occurrences they join; it never "
            "removes or replaces a link, and never takes a detection out of its occurrence."
        ),
    )

    preview_only: bool = pydantic.Field(
        False,
        title="Preview only",
        description=(
            "Work out the links and merges and report how many there would be on the job, without changing "
            "anything."
        ),
    )

    @pydantic.root_validator(skip_on_failure=True)
    def _exactly_one_scope(cls, values: dict) -> dict:
        scopes = [values.get("source_image_collection_id"), values.get("event_ids") or None]
        if sum(s is not None for s in scopes) != 1:
            raise ValueError("Provide exactly one of source_image_collection_id or event_ids")
        return values

    class Config:
        extra = "forbid"
