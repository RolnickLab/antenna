"""Tests for which classification arrays are stored and how probabilities are read back."""

from django.test import SimpleTestCase

from ami.main.api.serializers import ClassificationSerializer
from ami.main.models import Classification
from ami.ml.classification_arrays import arrays_to_store, class_probabilities
from ami.utils.stats import softmax


class TestArraysToStore(SimpleTestCase):
    """The logits are always stored; the scores only when they differ from what the logits give."""

    def test_scores_dropped_when_they_equal_softmax_of_logits(self):
        logits = [2.0, 1.0, 5.0]
        self.assertEqual(arrays_to_store(softmax(logits).tolist(), logits), (None, logits))

    def test_scores_dropped_when_logits_are_a_copy_of_them(self):
        """A service that sends its probabilities in both fields keeps them as logits only."""
        scores = softmax([2.0, 1.0, 5.0]).tolist()
        self.assertEqual(arrays_to_store(scores, list(scores)), (None, scores))

    def test_real_logits_that_look_like_probabilities_are_kept(self):
        """Real logits that sum to 1 keep their scores: without them the logits would be read as probabilities."""
        logits = [0.2, 0.3, 0.5]
        scores = softmax(logits).tolist()
        self.assertEqual(arrays_to_store(scores, logits), (scores, logits))

    def test_calibrated_scores_of_a_many_class_model_are_kept(self):
        """Calibrated scores are kept even though each tiny probability is close to softmax(logits)."""
        logits = [0.5 * ((i * 7919) % 101) / 101 for i in range(29_000)]
        calibrated = softmax([x / 1.5 for x in logits]).tolist()
        self.assertEqual(arrays_to_store(calibrated, logits), (calibrated, logits))

    def test_arrays_kept_as_sent_when_they_cannot_be_compared(self):
        """Without both arrays at the same length there is nothing to deduplicate; empty arrays become NULL."""
        cases = [
            ("scores without logits", [0.9], None, ([0.9], None)),
            ("different lengths", [0.4, 0.6], [1.0, 2.0, 3.0], ([0.4, 0.6], [1.0, 2.0, 3.0])),
            ("empty arrays", [], [], (None, None)),
        ]
        for name, scores, logits, expected in cases:
            with self.subTest(name):
                self.assertEqual(arrays_to_store(scores, logits), expected)


class TestProbabilities(SimpleTestCase):
    """A classification reports its probabilities whichever array it stores."""

    def test_logits_take_precedence_over_stored_scores(self):
        """The logits are the primary source, so calibrated scores stored beside them are not read."""
        got = class_probabilities([1.0, 3.0, 2.0], [0.7, 0.2, 0.1])
        for value, expected in zip(got, softmax([1.0, 3.0, 2.0])):
            self.assertAlmostEqual(value, expected, places=12)

    def test_arrays_read_as_they_are_when_softmax_does_not_apply(self):
        """Stored values are returned unchanged when there are no real logits to apply softmax to."""
        prob_scores = softmax([0.2, 0.3, 0.5]).tolist()
        cases = [
            ("stored scores without logits", None, [0.7, 0.2, 0.1], [0.7, 0.2, 0.1]),
            ("logits that are probabilities", [0.2, 0.8], None, [0.2, 0.8]),
            # Both arrays are kept only when they differ, so the logits are then real and the scores win.
            ("scores beside logits that look like probabilities", [0.2, 0.3, 0.5], prob_scores, prob_scores),
            ("neither array", None, None, []),
        ]
        for name, logits, scores, expected in cases:
            with self.subTest(name):
                self.assertEqual(class_probabilities(logits, scores), expected)

    def test_api_returns_scores_computed_from_logits(self):
        """A row that stores only logits still reports sorted top scores and a filled API ``scores`` field."""
        logits = [1.0, 3.0, 2.0]
        expected = softmax(logits)
        clf = Classification(scores=None, logits=logits)

        top = list(clf.top_scores_with_index(2))
        self.assertEqual([index for index, _ in top], [1, 2])
        self.assertAlmostEqual(top[0][1], expected[1], places=12)

        api_scores = ClassificationSerializer().get_scores(clf)
        self.assertEqual(len(api_scores), 3)
        for got, want in zip(api_scores, expected):
            self.assertAlmostEqual(got, want, places=12)
