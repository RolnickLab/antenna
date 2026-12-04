# Canonical Patterns — Reuse Before Reinventing

"Use our existing pattern" is the most repeated review comment in this repository's history.
Check this list before writing a new helper, view method, or response format. Add to it
whenever a reviewer points at an existing pattern — that's the signal the pattern is
canonical but was undocumented.

## Backend (Django/DRF)

| Pattern | Where | Use for |
|---|---|---|
| `SingleParamSerializer` | `ami/base/serializers.py:108` (usage: `ami/base/views.py:47`) | Validating individual GET params — returns 400 on bad input instead of a 500 |
| `url_boolean_param()` | `ami/utils/fields.py:5` (usage: `ami/jobs/views.py:165`) | Boolean query params, e.g. `?incomplete_only=true` |
| `ProjectMixin` / `require_project` | `ami/base/views.py:67-96` | Project scoping on viewsets. Set `require_project` explicitly on every new viewset; `get_active_project()` raises 400/404 for you |
| Permission base classes | `ami/base/permissions.py:20` (`IsActiveStaffOrReadOnly`), `:118` (`IsProjectMemberOrReadOnly`), `:147` (`ObjectPermission`) | Object-level enforcement. `ObjectPermission` delegates to the model's `check_permission()`. DRF calls `check_object_permissions()` via `get_object()` — never look up objects by raw pk |
| `apply_default_filters()` | `ami/main/models_future/occurrences.py:299` (OccurrenceQuerySet) | All occurrence-related querysets — combines score thresholds + hierarchical taxa lists. Respects `apply_defaults=false` |
| Stats endpoints | `docs/claude/reference/api-stats-pattern.md` | Aggregate/leaderboard/chart endpoints: `GenericViewSet` + `@action` per stat kind, pure querysets in `ami/main/models_future/<entity>.py`, scalar dicts (not paginated lists) |
| Pydantic schemas | `ami/<app>/schemas.py` (exists in `base`, `utils`, `jobs`, `ml`, `main/api`, `main/checks`) | All structured payloads. Don't pass raw dicts where a schema exists |
| Queryset construction | Override `get_queryset()` | That's the method overridden everywhere else — don't build querysets inside individual actions |
| Dropdown / filter choices | `SourceImageCollectionViewSet.choices` (`ami/main/api/views.py:1024`), `JobViewSet.choices` (`ami/jobs/views.py:263`), `station_ref_choices` for devices and sites (`ami/main/api/views.py:2614`); UI routes `*_CHOICES` in `ui/src/data-services/constants.ts` | Any picker or filter options. A `@action(detail=False)` named `choices` that requires `project_id`, returns a slim name serializer, and caps one response with `ChoicesPagination` (`:941`). Don't add a query-param mode to the general list endpoint: it inherits the full serializer and its fields |
| API responses | DRF serializers | Not hand-built dict responses |
| Test data | `ami/tests/fixtures/` (main.py, images.py, ml.py), `ami/users/tests/factories.py` | Use fixtures/factories, not manual model instantiation |
| Query-count assertion | `ami/ml/tests.py:1006` | `assertNumQueries` example — pair with a multi-row fixture |
| Permission matrix test | `ami/main/tests.py:1532-1590` | Template: owner / member / other-user tests asserting 200/403 per endpoint action |
| Feature vectors (`DetectionEmbedding`) | `ami/ml/models/embedding.py`, writer in `ami/ml/embeddings/writer.py` | One row per (detection, algorithm), first vector kept, length declared per algorithm (`Algorithm.embedding_dimensions`). Every read filters by one algorithm (`for_algorithm`); never compare vectors across algorithms. Full guide: `docs/claude/reference/feature-vectors.md` |
| `build_processed_by_algorithm_q()`, `build_created_or_updated_by_job_q()` | `ami/main/models_future/filters.py` (usage: `OccurrenceQuerySet.processed_by_algorithm`, `created_or_updated_by_job`) | Occurrences an algorithm or a job left a result on. Both read the same output tables (detections, classifications, feature vectors, algorithm results); add a new output table to both and to `Algorithm.objects.used_in_project()` |
| `update_calculated_fields()` | `ami/base/models.py:165` (usage: `ami/tests/fixtures/main.py:166`) | Refresh cached aggregates after related-data changes / bulk operations |
| Similarity sort | `OccurrenceQuerySet.with_visual_similarity()` (usage: `OccurrenceViewSet._order_by_visual_similarity`, `ami/main/api/views.py`) | `?ordering=visual_similarity&similar_to=<id>`: cosine distance to one algorithm's vectors, computed inside a correlated subquery so GROUP BY evaluates it once per occurrence; NULL (no vector) sorts last. `similar_to` is required; `OccurrencePagination.get_count` counts without the distance and refuses lists above `SIMILARITY_SORT_MAX_OCCURRENCES`; the list runs with `SET LOCAL jit = off`; `apply_default_filters(keep_pk=seed)` keeps the seed visible; each row carries `visual_similarity` (cosine similarity, `CosineSimilarityField` on the `visual_distance` annotation), absent from other lists and from exports |

## Conventions

- **Raise, don't return sentinels** — error paths raise; DRF serializer validation produces the 4xx.
- **Schemas live in `ami/<app>/schemas.py`** — new Pydantic models go there, not inline in views/tasks.
- **Naming**: API filter keys for IDs use the `_id` suffix (`project_id`, not `project`). Renaming a public API param is a breaking change — keep the old name working or coordinate the frontend change in the same PR.

## Frontend

See `ui/CLAUDE.md` for frontend conventions, and
`docs/claude/reference/react-form-to-drf-values.md` for the form-value → DRF serializer
behavior reference.

Filter and picker options come from a backend `choices` endpoint (see the Backend table): add an
`API_ROUTES.*_CHOICES` route in `ui/src/data-services/constants.ts` and pass it to `EntityPicker`
as `collection`, as `components/filtering/filters/capture-set-filter.tsx` and `device-filter.tsx` do.
