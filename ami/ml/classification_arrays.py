"""
Which per-class arrays a classification stores, and how its probabilities are read back.

The logits are the primary per-class output. For a classifier with thousands of classes the
``scores`` and ``logits`` arrays are most of the database, and scores equal softmax(logits)
for classifiers that report real logits, so only the logits are stored for them. The
``scores`` field remains for older rows without logits and is to be removed once those rows
are brought up to date (see #1513).

These are pure functions with no model dependency, so both the ``main`` models and the
``ml`` ingestion and post-processing code can use them.
"""

import typing

import numpy as np

from ami.utils.stats import softmax

# Relative and absolute tolerance for "the scores are softmax(logits)". Scores computed in
# float32 by the model differ from a float64 softmax by at most ~3e-6 (measured on production
# rows); a relative check keeps calibrated scores of a many-class model, which are all tiny.
SOFTMAX_RTOL = 1e-3
SOFTMAX_ATOL = 1e-9


def logits_are_probabilities(logits: typing.Sequence[float]) -> bool:
    """True when ``logits`` holds a probability distribution rather than raw logits.

    Some classifications store the softmax output in both ``scores`` and ``logits``. Real
    logits from a many-class model do not sum to 1. A two-class model's real logits can,
    which only means both arrays are kept.
    """
    values = np.asarray(logits, dtype=float)
    return bool(values.size and values.min() >= 0.0 and values.max() <= 1.0 and abs(values.sum() - 1.0) < 1e-3)


def arrays_to_store(
    scores: list[float] | None, logits: list[float] | None
) -> tuple[list[float] | None, list[float] | None]:
    """Return the ``(scores, logits)`` to save, leaving out an array the other one makes redundant.

    - Logits that are a copy of the scores are left out: they are not logits.
    - Scores equal to softmax(logits), with the same top class, are left out, unless the
      logits look like probabilities: ``class_probabilities()`` could not then tell them apart.
    - Otherwise both are kept, for example a model whose scores are calibrated.
    """
    scores, logits = scores or None, logits or None
    if not scores or not logits or len(scores) != len(logits):
        return scores, logits
    if logits_are_probabilities(logits):
        if np.allclose(logits, scores, rtol=SOFTMAX_RTOL, atol=SOFTMAX_ATOL):
            return scores, None
        return scores, logits
    stored = np.asarray(scores, dtype=float)
    derived = softmax(logits)
    if int(stored.argmax()) == int(derived.argmax()) and np.allclose(
        derived, stored, rtol=SOFTMAX_RTOL, atol=SOFTMAX_ATOL
    ):
        return None, logits
    return scores, logits


def class_probabilities(logits: list[float] | None, scores: list[float] | None) -> list[float]:
    """The per-class probabilities, computed from the logits when there are logits.

    - Real logits: softmax(logits). Stored scores are ignored, including calibrated ones.
    - Logits that look like probabilities: used as they are, unless scores are also stored.
      Both arrays are kept only when the two differ, so the stored scores are then used.
    - No logits: the stored scores, which older rows and masked rows hold. Else empty.
    """
    if logits:
        if not logits_are_probabilities(logits):
            return softmax(logits).tolist()
        if not scores:
            return list(logits)
    return list(scores) if scores else []
