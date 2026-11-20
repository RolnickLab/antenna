from __future__ import annotations

from django.db.models import Count

from ami.main.models import Classification, Event
from ami.ml.models.embedding import DetectionEmbedding
from ami.ml.post_processing.admin.forms import SchemaActionForm
from ami.ml.post_processing.tracking import TrackingConfig


class TrackingActionForm(SchemaActionForm):
    """Knobs surfaced when an admin triggers Occurrence tracking.

    Every field is generated from ``TrackingConfig``; the scope (capture set or sessions) is supplied
    by the admin entry point. When the scope is a set of sessions, the feature extractor and the species
    classifier are filled in from what is stored for those sessions, so a run compares appearance without
    the operator looking up algorithm ids. The operator can clear either field to compare boxes only.
    """

    schema = TrackingConfig
    exclude_fields = ("source_image_collection_id", "event_ids")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        scope = self.scope_queryset
        if scope is None or scope.model is not Event:
            return
        self.fields["feature_extraction_algorithm_id"].initial = _most_used_algorithm_id(
            # Classifiers can store vectors too; a dedicated embedding model is the better comparison.
            DetectionEmbedding.objects.filter(detection__source_image__event__in=scope).order_by(),
            prefer={"algorithm__task_type": "embedding"},
        )
        self.fields["species_label_algorithm_id"].initial = _most_used_algorithm_id(
            Classification.objects.filter(detection__source_image__event__in=scope, terminal=True).order_by()
        )


def _most_used_algorithm_id(queryset, prefer: dict | None = None) -> int | None:
    """Return the algorithm with the most rows in ``queryset``; the lowest id wins a tie.

    Rows that match ``prefer`` are counted first, and the other rows are used only when none match.
    """
    for candidates in ([queryset.filter(**prefer)] if prefer else []) + [queryset]:
        row = candidates.values("algorithm_id").annotate(n=Count("pk")).order_by("-n", "algorithm_id").first()
        if row:
            return row["algorithm_id"]
    return None
