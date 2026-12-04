"""
Which per-class arrays a classification stores, and how its probabilities are read back.

The logits are the primary per-class output, and they are always stored. For a classifier
with thousands of classes the two arrays are most of the database, and the scores usually
add nothing: they equal softmax(logits), or the logits themselves when a service sends its
probabilities in both fields. The ``scores`` field is deprecated. It is stored only when it
differs from what the logits give, and it remains on older rows and class masking output,
which have no logits, until #1513 removes it.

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

    Some services send the softmax output in both ``scores`` and ``logits``. Real logits
    from a many-class model do not sum to 1. A model's real logits can, which only means
    both arrays are kept.
    """
    values = np.asarray(logits, dtype=float)
    return bool(values.size and values.min() >= 0.0 and values.max() <= 1.0 and abs(values.sum() - 1.0) < 1e-3)


def arrays_to_store(
    scores: list[float] | None, logits: list[float] | None
) -> tuple[list[float] | None, list[float] | None]:
    """Return the ``(scores, logits)`` to save: the logits always, the scores only when they add information.

    The scores are left out when they match what ``class_probabilities()`` reads from the
    logits alone, with the same top class: softmax(logits) for real logits, or the logits
    themselves when they are already probabilities (a service that sends one array in both
    fields). The scores are kept when they differ, for example calibrated scores, or real
    logits that look like probabilities, which would otherwise be read as probabilities.
    """
    scores, logits = scores or None, logits or None
    if not scores or not logits or len(scores) != len(logits):
        return scores, logits
    stored = np.asarray(scores, dtype=float)
    derived = np.asarray(class_probabilities(logits, None), dtype=float)
    if int(stored.argmax()) == int(derived.argmax()) and np.allclose(
        derived, stored, rtol=SOFTMAX_RTOL, atol=SOFTMAX_ATOL
    ):
        return None, logits
    return scores, logits


def class_probabilities(logits: list[float] | None, scores: list[float] | None) -> list[float]:
    """The per-class probabilities, computed from the logits when there are logits.

    - Real logits: softmax(logits). Stored scores are ignored, including calibrated ones.
    - Logits that look like probabilities: used as they are, never passed through softmax
      again, unless scores are also stored. ``arrays_to_store()`` keeps both only when the
      scores differ from these logits, so the logits are then real and the scores are used.
    - No logits: the stored scores, which older rows and masked rows hold. Else empty.
    """
    if logits:
        if not logits_are_probabilities(logits):
            return softmax(logits).tolist()
        if not scores:
            return list(logits)
    return list(scores) if scores else []
