import datetime

import numpy as np
import pydantic
from django.test import SimpleTestCase

from ami.ml.post_processing.tracking.config import TrackingConfig
from ami.ml.post_processing.tracking.matching import (
    Appearance,
    TopLabel,
    captures_too_far_apart,
    cosine_similarity,
    crowding_multiplier,
    labels_conflict,
    pair_cost,
    select_links,
)

BOX = [100, 100, 200, 200]
DIAG = 1000 * 2**0.5


def _config(**kwargs) -> TrackingConfig:
    return TrackingConfig(event_ids=[1], **kwargs)


class TestTrackingConfig(SimpleTestCase):
    def test_defaults_weigh_the_box_terms_equally_with_every_limit_off_and_identified_sessions_tracked(self):
        config = _config()
        self.assertEqual(
            (config.cost_threshold, config.iou_weight, config.size_weight, config.distance_weight),
            (0.9, 1.0, 1.0, 1.0),
        )
        for name in ("min_iou", "min_size_ratio", "max_distance", "max_capture_interval_seconds"):
            self.assertIsNone(getattr(config, name), name)
        self.assertFalse(config.skip_if_human_identifications)
        self.assertTrue(config.require_fresh_event)

    def test_default_appearance_values_wait_for_an_algorithm_to_be_chosen(self):
        """The appearance defaults are set, but no algorithm is, so a default run compares boxes only."""
        config = _config()
        self.assertIsNone(config.feature_extraction_algorithm_id)
        self.assertIsNone(config.species_label_algorithm_id)
        self.assertEqual(
            (config.appearance_min_similarity, config.species_conflict_penalty, config.crowding_reference_count),
            (0.47, 0.5, 5),
        )

    def test_exactly_one_scope(self):
        with self.assertRaises(pydantic.ValidationError):
            TrackingConfig()
        with self.assertRaises(pydantic.ValidationError):
            TrackingConfig(source_image_collection_id=1, event_ids=[1])
        TrackingConfig(source_image_collection_id=1)

    def test_values_outside_their_range_are_rejected(self):
        for bad in (
            {"min_iou": 1.5},
            {"min_size_ratio": -0.1},
            {"max_distance": -1},
            {"max_capture_interval_seconds": 0},
            {"iou_weight": -1},
            {"cost_threshold": -1},
            {"unknown_option": 1},
        ):
            with self.subTest(bad), self.assertRaises(pydantic.ValidationError):
                _config(**bad)

    def test_every_tunable_has_a_title_and_help_text(self):
        for name, field in TrackingConfig.__fields__.items():
            if name in ("source_image_collection_id", "event_ids"):
                continue
            self.assertTrue(field.field_info.title, name)
            self.assertTrue(field.field_info.description, name)


class TestPairCost(SimpleTestCase):
    def test_default_cost_is_the_weighted_sum_of_the_three_terms(self):
        shifted = [150, 100, 250, 200]
        # IoU with the +1 pixel convention: overlap 51x101, union 2*101*101 - 51*101.
        expected = (1 - 51 * 101 / (2 * 101 * 101 - 51 * 101)) + 0.0 + 50 / DIAG
        self.assertAlmostEqual(pair_cost(BOX, shifted, DIAG, _config()), expected)

    def test_identical_boxes_cost_nothing(self):
        self.assertAlmostEqual(pair_cost(BOX, BOX, DIAG, _config()), 0.0)

    def test_weights_scale_their_term(self):
        shifted = [150, 100, 250, 200]
        base = pair_cost(BOX, shifted, DIAG, _config())
        no_overlap_term = pair_cost(BOX, shifted, DIAG, _config(iou_weight=0))
        self.assertAlmostEqual(base - no_overlap_term, 1 - 51 * 101 / (2 * 101 * 101 - 51 * 101))
        doubled = pair_cost(BOX, shifted, DIAG, _config(iou_weight=2))
        self.assertAlmostEqual(doubled - base, 1 - 51 * 101 / (2 * 101 * 101 - 51 * 101))
        self.assertAlmostEqual(pair_cost(BOX, shifted, DIAG, _config(distance_weight=2)), base + 50 / DIAG)
        smaller = [100, 100, 150, 150]
        self.assertAlmostEqual(
            pair_cost(BOX, smaller, DIAG, _config(size_weight=0)),
            pair_cost(BOX, smaller, DIAG, _config(size_weight=3)) - 3 * (1 - 51 * 51 / (101 * 101)),
        )

    def test_each_enabled_limit_rejects_a_pair_that_fails_it(self):
        shifted = [150, 100, 250, 200]  # IoU about 0.33, same size, centres 50 px apart
        smaller = [100, 100, 150, 150]  # smaller box: size ratio about 0.25
        self.assertIsNotNone(pair_cost(BOX, shifted, DIAG, _config(min_iou=0.3)))
        self.assertIsNone(pair_cost(BOX, shifted, DIAG, _config(min_iou=0.5)))
        self.assertIsNotNone(pair_cost(BOX, smaller, DIAG, _config(min_size_ratio=0.2)))
        self.assertIsNone(pair_cost(BOX, smaller, DIAG, _config(min_size_ratio=0.5)))
        self.assertIsNotNone(pair_cost(BOX, shifted, DIAG, _config(max_distance=0.05)))
        self.assertIsNone(pair_cost(BOX, shifted, DIAG, _config(max_distance=0.03)))

    def test_a_pair_failing_a_limit_is_not_a_candidate_even_at_a_huge_cutoff(self):
        links = select_links([(1, BOX)], [(2, [150, 100, 250, 200])], DIAG, _config(min_iou=0.9, cost_threshold=99))
        self.assertEqual(links, [])

    def test_links_are_one_to_one_and_lowest_cost_wins(self):
        left, right = [100, 100, 200, 200], [700, 700, 800, 800]
        links = select_links(
            [(1, left), (2, right)], [(3, [705, 700, 805, 800]), (4, [110, 100, 210, 200])], DIAG, _config()
        )
        self.assertEqual([(a, b) for a, b, _ in links], [(2, 3), (1, 4)])
        self.assertLessEqual(links[0][2], links[1][2])

        # Two detections competing for one target: only one links, and a tie goes to the lower id.
        links = select_links([(1, BOX), (2, BOX)], [(3, BOX)], DIAG, _config())
        self.assertEqual([(a, b) for a, b, _ in links], [(1, 3)])


class TestIntervalLimit(SimpleTestCase):
    def test_captures_further_apart_than_the_interval_limit_or_without_a_time_are_not_compared(self):
        t0 = datetime.datetime(2026, 7, 1, 22, 0, 0)
        near, far = t0 + datetime.timedelta(seconds=20), t0 + datetime.timedelta(seconds=45)
        first = t0
        self.assertFalse(captures_too_far_apart(first, far, _config()))
        config = _config(max_capture_interval_seconds=30)
        self.assertFalse(captures_too_far_apart(first, near, config))
        self.assertTrue(captures_too_far_apart(first, far, config))
        self.assertTrue(captures_too_far_apart(first, None, config))


class TestAppearanceTerms(SimpleTestCase):
    """Each appearance term changes a cost only when its setting is on and its input is present."""

    SHIFTED = [110, 100, 210, 200]

    def test_cost_is_unchanged_when_every_appearance_setting_is_off(self):
        config = _config(species_conflict_penalty=0, crowding_reference_count=None)
        plain = pair_cost(BOX, self.SHIFTED, DIAG, config)
        self.assertEqual(plain, pair_cost(BOX, self.SHIFTED, DIAG, config, unrelated_labels=True, detection_count=50))

    def test_similarity_adds_one_minus_similarity_times_the_weight(self):
        plain = pair_cost(BOX, self.SHIFTED, DIAG, _config())
        cost = pair_cost(BOX, self.SHIFTED, DIAG, _config(appearance_weight=2.0), similarity=0.75)
        self.assertAlmostEqual(cost, plain + 0.5)

    def test_pair_below_the_minimum_similarity_is_never_a_candidate(self):
        config = _config(appearance_min_similarity=0.47, cost_threshold=99)
        self.assertIsNone(pair_cost(BOX, BOX, DIAG, config, similarity=0.46))
        self.assertIsNotNone(pair_cost(BOX, BOX, DIAG, config, similarity=0.47))
        # A pair with a missing vector is compared on its boxes alone.
        self.assertIsNotNone(pair_cost(BOX, BOX, DIAG, config, similarity=None))

    def test_unrelated_labels_add_the_penalty(self):
        config = _config(species_conflict_penalty=0.5)
        plain = pair_cost(BOX, self.SHIFTED, DIAG, config)
        self.assertAlmostEqual(pair_cost(BOX, self.SHIFTED, DIAG, config, unrelated_labels=True), plain + 0.5)

    def test_labels_conflict_only_when_both_are_confident_and_unrelated(self):
        moth = TopLabel(taxon_id=10, score=0.9, ancestor_ids=frozenset({1, 2}))
        other = TopLabel(taxon_id=20, score=0.9, ancestor_ids=frozenset({1, 3}))
        genus = TopLabel(taxon_id=2, score=0.9, ancestor_ids=frozenset({1}))
        unsure = TopLabel(taxon_id=20, score=0.1, ancestor_ids=frozenset({1, 3}))
        self.assertTrue(labels_conflict(moth, other, 0.2))
        self.assertFalse(labels_conflict(moth, moth, 0.2))
        self.assertFalse(labels_conflict(moth, genus, 0.2))
        self.assertFalse(labels_conflict(moth, unsure, 0.2))
        self.assertFalse(labels_conflict(moth, None, 0.2))

    def test_crowding_raises_the_distance_term_only_above_the_reference_count(self):
        config = _config(crowding_reference_count=5)
        self.assertEqual(crowding_multiplier(3, config), 1.0)
        self.assertEqual(crowding_multiplier(5, config), 1.0)
        self.assertGreater(crowding_multiplier(40, config), 1.0)
        self.assertEqual(crowding_multiplier(40, _config(crowding_reference_count=None)), 1.0)

    def test_select_links_prefers_the_detection_that_looks_the_same(self):
        # Detection 2 overlaps slightly better, but detection 3 has the same vector as detection 1.
        near, alike = [102, 100, 202, 200], [106, 100, 206, 200]
        appearance = Appearance(vectors={1: [1.0, 0.0], 2: [0.0, 1.0], 3: [1.0, 0.0]})
        self.assertEqual(select_links([(1, BOX)], [(2, near), (3, alike)], DIAG, _config())[0][:2], (1, 2))
        links = select_links([(1, BOX)], [(2, near), (3, alike)], DIAG, _config(), appearance)
        self.assertEqual(links[0][:2], (1, 3))

    def test_select_links_refuses_a_pair_below_the_minimum_similarity(self):
        appearance = Appearance(vectors={1: [1.0, 0.0], 2: [0.0, 1.0]})
        config = _config(appearance_min_similarity=0.47, cost_threshold=99)
        self.assertEqual(select_links([(1, BOX)], [(2, BOX)], DIAG, config, appearance), [])


class TestCosineSimilarityInputs(SimpleTestCase):
    """Vectors compare the same whether they arrive as lists, numpy arrays or pgvector objects.

    The database driver returns the half-precision embedding column as a ``pgvector.HalfVector``,
    which numpy cannot convert on its own. A regression shows up as a TypeError during tracking.
    """

    A = [1.0, 0.0, 1.0]
    B = [1.0, 1.0, 0.0]
    EXPECTED = 0.5

    def test_lists(self):
        self.assertAlmostEqual(cosine_similarity(self.A, self.B), self.EXPECTED)

    def test_numpy_arrays(self):
        self.assertAlmostEqual(cosine_similarity(np.array(self.A), np.array(self.B)), self.EXPECTED)

    def test_pgvector_half_vectors(self):
        pgvector = self._pgvector()
        self.assertAlmostEqual(
            cosine_similarity(pgvector.HalfVector(self.A), pgvector.HalfVector(self.B)), self.EXPECTED, places=3
        )

    def test_pgvector_full_and_sparse_vectors(self):
        pgvector = self._pgvector()
        self.assertAlmostEqual(cosine_similarity(pgvector.Vector(self.A), self.B), self.EXPECTED, places=5)
        self.assertAlmostEqual(
            cosine_similarity(pgvector.SparseVector(self.A), np.array(self.B)), self.EXPECTED, places=5
        )

    def _pgvector(self):
        try:
            import pgvector
        except ImportError:
            self.skipTest("pgvector is not installed")
        return pgvector
