from django.db.models import F, OrderBy
from django.forms import FloatField, IntegerField
from django_filters.rest_framework import NumberFilter
from rest_framework.filters import BaseFilterBackend, OrderingFilter


class RelatedIdFilter(NumberFilter):
    """Filter a foreign key by integer id without enumerating the related table.

    django-filter's auto-generated ``ModelChoiceFilter`` renders the browsable API's
    filter form as a ``<select>`` with one option per row of the related table, which
    times out on production-sized tables. A plain number input accepts the same
    ``?<field>=<id>`` query parameter. The form field is an ``IntegerField`` rather than
    ``NumberFilter``'s ``DecimalField`` so a fractional value is rejected with 400 instead
    of being truncated to a different, valid id. See #1391 and
    https://www.django-rest-framework.org/topics/browsable-api/#handling-choicefield-with-large-numbers-of-items
    """

    field_class = IntegerField


class NullsLastOrderingFilter(OrderingFilter):
    def get_ordering(self, request, queryset, view):
        # A view lists orderings it applies itself (they are not in ordering_fields). Without this
        # the filter drops them and applies the view's default ordering over the view's own.
        if request.query_params.get(self.ordering_param) in getattr(view, "self_applied_orderings", ()):
            return None
        values = super().get_ordering(request, queryset, view)
        if not values:
            return values
        ordering = [
            OrderBy(F(value.lstrip("-")), descending=value.startswith("-"), nulls_last=True) for value in values
        ]
        # Rows that tie on every requested field, such as the many occurrences without a tracking
        # figure, need a fixed order, or a row can move between pages from one request to the next.
        if not any(value.lstrip("-") in ("pk", "id") for value in values):
            ordering.append(OrderBy(F("pk")))
        return ordering


class ThresholdFilter(BaseFilterBackend):
    """
    Filter a numeric field by a minimum value.

    Usage:

    Filter occurrences by their determination score:
    GET /occurrences/?score=0.5
    This will return all occurrences with a determination score greater than or equal to 0.5.

    Customize the query_param and filter_param to match your API and model fields using
    the create method.

    Example:

    DeterminationScoreFilter = ThresholdFilter.create(
        query_param="classification_threshold",
        filter_param="determination_score",
    )
    OODScoreFilter = ThresholdFilter.create("determination_ood_score")

    class OccurrenceViewSet(DefaultViewSet):
        filter_backends = DefaultViewSetMixin.filter_backends + [
            DeterminationScoreFilter,
            OODScoreFilter,
        ]
    """

    query_param = "score"
    filter_param = "score"

    def filter_queryset(self, request, queryset, view):
        value = FloatField(required=False).clean(request.query_params.get(self.query_param))
        if value:
            filters = {f"{self.filter_param}__gte": value}
            queryset = queryset.filter(**filters)
        return queryset

    @classmethod
    def create(cls, query_param: str, filter_param: str | None = None) -> type["ThresholdFilter"]:
        class_name = f"{cls.__name__}_{query_param}"
        if filter_param is None:
            filter_param = query_param
        return type(
            class_name,
            (cls,),
            {
                "query_param": query_param,
                "filter_param": filter_param,
            },
        )
