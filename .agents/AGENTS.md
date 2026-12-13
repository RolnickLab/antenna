# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Guidelines

**IMPORTANT - Cost Optimization:**
Every call to the AI model API incurs a cost and requires electricity. Be smart and make as few requests as possible. Each request gets subsequently more expensive as the context increases.

**Efficient Development Practices:**
- Add learnings and gotchas to this file to avoid repeating mistakes and trial & error
- Check `docs/claude/INDEX.md` for existing reference docs, runbooks, and plans before exploring the codebase from scratch
- Ignore line length and type errors until the very end; use command line tools to fix those (black, flake8)
- Always prefer command line tools to avoid expensive API requests (e.g., use git and jq instead of reading whole files)
- Use bulk operations and prefetch patterns to minimize database queries

**Performance Optimization:**
- django-cachalot handles automatic query caching - don't add manual caching layers on top
- Focus on optimizing cold queries first before adding caching
- When ordering by annotated fields, pagination COUNT queries include those annotations - use `.values('pk')` to strip them
- For large tables (>10k rows), consider fuzzy counting using PostgreSQL's pg_class.reltuples
- **Run `EXPLAIN (ANALYZE)` before claiming anything about a query plan.** Do not describe a query as "uses the index", "stays off the table", or "only touches N rows" from reading the ORM expression — verify it. A filter that looks bounded can still trigger a `Seq Scan`: an anti-join such as `pipelines__isnull=True` hides the candidate ids at plan time, so Postgres scans the whole table despite an index being available. Materializing the ids first and filtering on `field__in=[literal ids]` is what lets the planner use the index.
- **Measure on the largest project in the local database, and survey several project sizes.** The local DB is a copy of production — use it. A small or empty project routinely hides the defect. If a query's cost does not move with project size, it is bound by total table size and will degrade as the platform grows regardless of tenant. Wrap timing loops in `cachalot_disabled()` and rebuild the queryset each iteration, or a reused queryset serves from `_result_cache` and reports a fake ~0 ms.

**Git Commit Guidelines:**
- Do NOT include "Generated with Claude Code" in commit messages
- ALWAYS include "Co-Authored-By: Claude <noreply@anthropic.com>" at the end of commit messages

## Pull Request Conventions

These conventions keep PR titles and descriptions readable for the whole team — product, QA, ops, and engineers who have not seen the diff. The PR template lives at `.github/pull_request_template.md`; the rules below are the parts treated as mandatory.

### Title: lead with the user-facing effect

A title states what the change does for a user, operator, or system, in plain language. It should make sense to someone who has not opened the diff.

- **Effect first, mechanism second.** Push the "how" (serializers, querysets, cache internals, env var names) into the body.
  - Avoid: `emit storage URL direct from serializer when cache is warm`
  - Prefer: `Store and serve full URLs instead of hitting the web server`
- **Bare sentence-case imperative.** Concrete verb first (Add, Allow, Speed up, Filter, Require, Improve, Stop, Show). No Conventional-Commit prefix (`feat:` / `fix:` / `chore:`) in the title, no code or module names, and no ticket number (reference it in the body with `Closes #N`).
- **Capture the whole PR's purpose, not just the most visible change.** When a PR establishes a pattern, framework, or cleanup that later work builds on, name that intent rather than titling the PR after the one example that demonstrates it. A second clause is fine: "Add cancel button to jobs & establish the pattern for future buttons".

### Body: a Summary and a List of Changes are mandatory

Every PR body opens with:

1. **`## Summary`** — a short, plain-language paragraph stating the purpose of the change and its effect for the user, operator, or system. Written so the whole team can read it; implementation detail belongs in `## Detailed Description` below.
2. **`### List of Changes`** — a numbered list or a table. Each change has, at minimum, a plain user-effect description. Optionally add a column for the technical/implementation detail, plus any other helpful columns (affected area, risk, migration). Lead with the user-effect; do not reduce it to a bare list of class or method names.

### Screenshots: attach them with `gh --attach`

UI changes get screenshots in the PR body. GitHub CLI 2.99 and later uploads them directly, so there is no need to host images on a branch, a fork, or a bucket:

1. Write the body with a relative reference where each image belongs: `![The job filter, open](./03-job-filter.png)`.
2. From the directory holding the screenshots, run `gh pr edit <N> --body-file body.md --attach './03-job-filter.png'`, repeating `--attach` for each file. Each referenced file is uploaded and its reference is rewritten in place to a `github.com/user-attachments/assets/...` URL; files the body does not reference are appended at the end. The same flag works on `gh pr create`, `gh pr comment`, and the `gh issue` commands.
3. Check the result: no `](./` references should remain in the body, and each asset URL should load.

This repository is public. Before attaching, look at each screenshot for real project, station, or job names from production data, and prefer a test project; an uploaded asset stays reachable by its URL even after the reference is removed.

### Examples

Real titles from this repository, drafted mechanism-first and then rewritten to lead with the effect:

| Drafted (mechanism) | Rewritten (effect) |
|----|----|
| `perf(api): rewrite collection counts as subqueries; trim capture list SELECT` | Speed up the captures list view |
| `perf(thumbnails): emit storage URL direct from serializer when cache is warm` | Option for thumbnails: store and serve full URLs instead of hitting the server |
| `feat(projects): wire session_time_gap_seconds into event grouping` | Allow users to customize the time gap between sessions |
| `fix(jobs): ack NATS after results-stage SREM; defer task_failure for in-flight async jobs` | Prevent jobs from hanging in STARTED state with no progress |
| `fix(newrelic): make app_name env-var-driven (drop from ini)` | Allow distinguishing data from different deployments in New Relic |

A few patterns worth copying:

- **Name the framework, not the demo.** `feat(post-processing): admin scaffolding precursor (pydantic schema, form base, parameterized template)` became *Framework for admins to trigger and review post-processing methods* — the title captures the capability, not the one example that exercises it.
- **Don't ship the branch-name auto-title.** `gh pr create` pre-fills the title from the branch slug, so titles like `Feat/taxa-covers` or `Fix/celery workers` slip through. Rewrite them: the latter became *Fix background tasks from disappearing*.

## Writing Comments, Docstrings, and PR Text

A confident but wrong comment is worse than no comment — future developers and agents read it as established fact and build on it. Match confidence to evidence.

- **Keep the load-bearing fact; cut unverified mechanism.** A reader changing a constant should not have to trust a paragraph of speculation. State what the code does and the one reason that matters.
- **Label guesses as guesses.** Use "best-guess", "not measured", "appears to" for anything you have not tested or profiled. Never state a hunch in the authoritative voice.
- **Short, then link.** Point to the PR or issue for the long reasoning (`See #1231`) instead of embedding it as truth. A PR thread is dated and discussable; an inline comment reads as eternal fact.
- **Keep comments to a few lines; put the investigation in the PR.** A rationale comment states the rule a future editor must not break, the one reason it exists, and a `See #NNNN` link — normally two or three lines, rarely more than four. Benchmark tables, before/after measurements, the history of what was tried, and anything a reviewer would want to argue with belong in the PR description, where they are dated and can be replied to. The same limit applies to docstrings on tests and helpers: say what the test protects, then link out for why it matters. Long explanatory blocks also age badly, because the next person to change the code updates the line and leaves the essay.

  ```python
  # Do not add .distinct(): neither scope can duplicate a row, and de-duplicating
  # sorts the logits and scores arrays — 208s versus 0.5s on a 55,530-row scope.
  # See #1376.
  ```
- **In PR descriptions, distinguish measured from inferred.** Numbers from a profiler, logs, or `ps` are measurements; numbers from reading code are estimates. Say which.

## Project Overview

Antenna is an Automated Monitoring of Insects ML Platform. It's a collaborative platform for processing and reviewing images from automated insect monitoring stations, maintaining metadata, and orchestrating multiple machine learning pipelines for analysis.

**Tech Stack**: Django 4.2 + DRF backend, React 18 + TypeScript frontend, Celery task queue, PostgreSQL database, MinIO S3-compatible storage, FastAPI ML processing services.

## Critical Configuration Patterns

### Timezone Handling

- **USE_TZ = False**: Django settings explicitly disable timezone support - all times are in local time, not UTC. This affects all datetime handling across the application and requires timezone information to be stored separately for each deployment.

### Project-Specific Filtering System

- **apply_default_filters()**: Sophisticated filtering system used throughout the codebase for Occurrence queries. Always use `Occurrence.objects.apply_default_filters(project, request)` instead of manual filtering. Respects `apply_defaults=false` query parameter to bypass filtering entirely.

- **build_occurrence_default_filters_q()**: Core filtering utility in `ami/main/models_future/filters.py` that combines score thresholds and hierarchical taxa inclusion/exclusion. Essential for maintaining consistent filtering across all occurrence-related queries.

- **Hierarchical taxa filtering**: Uses `parents_json` field for recursive taxonomy traversal. When filtering taxa, always include both direct matches and descendants via `parents_json__contains`.

## Deprecated Code Patterns

**IMPORTANT**: Avoid these deprecated patterns when working with the codebase.

- **Classification threshold parameters**: Deprecated in favor of project default filters system. Remove `classification_threshold` parameters from method signatures and use `apply_default_filters()` instead.

- **Job progress fields**: `stages`, `errors`, and `logs` fields in Job model are deprecated - use the logs relationship instead.

## Non-Standard Model Patterns

These patterns are specific to this codebase and may differ from typical Django conventions:

- **Project ownership**: Projects auto-add their owner to members via `ensure_owner_membership()` method in save(). Never manually manage owner membership.

- **Calculated fields**: Many models use `update_calculated_fields()` methods that must be called when related data changes. Always call these after bulk operations.

- **Event grouping**: Images are grouped into Events using `group_images_into_events()` function with 120-minute default gaps. Events are identified by `YYYY-MM-DD` format in `group_by` field.

## Domain Invariants & Correctness Rules

Silent-bug classes that reviewers have caught repeatedly. None of these are visible in a diff — check for them explicitly.

- **One feature extractor per similarity/clustering query.** Any query over classification features or embeddings MUST constrain to a single algorithm (feature extractor), otherwise the results are random noise. If a cross-algorithm query is intentional, document it with an inline comment.
- **`timezone.now()` vs `datetime.now()`**: use `django.utils.timezone.now()` for "now" timestamps. Use `datetime.now()` only when deliberately working with a deployment's local capture time, with a comment saying so.
- **ML-backend schema boundary**: schemas in `ami/ml/schemas.py` define the contract with external processing services. They must not reference Antenna-side concepts (projects, users, permissions) — the processing service never knows about them.
- **Raise, don't return sentinels.** Failure paths raise exceptions (or surface DRF 4xx via serializer validation) — never return an empty/None "success" response on error.
- **No `assert` in production code.** Assertions are stripped under `python -O`. Raise explicit exceptions.
- **Model change ⇒ migration in the same PR.** Run `python manage.py makemigrations --check --dry-run` before pushing (CI enforces this). A missing migration discovered mid-branch that belongs to main gets its own PR branched from main.
- **Changing `VALID_JOB_TYPES` requires a migration.** `Job.job_type_key` builds its `choices` from the registry, so adding/renaming a job type changes the field definition. The migration is state-only (no schema change), but Django still requires it, and it is easy to miss because nothing in the database schema changes.

## Development Commands

### Docker Compose (Primary Development Environment)

Start all services:
```bash
docker compose up -d
docker compose logs -f django celeryworker ui
```

Stop all services:
```bash
docker compose down
```

### Debugging with VS Code

Enable remote debugging with debugpy for Django and Celery services:

```bash
# One-time setup: copy the override example file
cp docker-compose.override-example.yml docker-compose.override.yml

# Start services (debugpy will be enabled automatically)
docker compose up

# In VS Code, attach debugger:
# - "Attach: Django" for web server debugging (port 5678)
# - "Attach: Celeryworker" for task debugging (port 5679)
# - "Attach: Django + Celery" for simultaneous debugging
```

**How it works:**
- The `docker-compose.override.yml` file sets `DEBUGGER=1` environment variable
- Start scripts (`compose/local/django/start` and `compose/local/django/celery/worker/start`) detect this and launch with debugpy
- VS Code launch configurations in `.vscode/launch.json` connect to the exposed ports
- The override file is git-ignored for local customization

**Disable debugging:**
```bash
rm docker-compose.override.yml
docker compose restart django celeryworker
```

### Testing worktree changes against main stack

Two routes — bind-mount worktree subdirs into the main stack (code-only changes, keeps real data) or run a duplicate stack from the worktree (full isolation, fresh empty volumes). Procedures, caveats, and cleanup steps: `docs/claude/reference/worktree-testing.md`.

### Backend (Django)

Run tests:
```bash
docker compose -f docker-compose.ci.yml run --rm django python manage.py test
```

Run specific test pattern:
```bash
docker compose -f docker-compose.ci.yml run --rm django python manage.py test -k pattern
```

Run tests with debugger on failure:
```bash
docker compose -f docker-compose.ci.yml run --rm django python manage.py test -k pattern --failfast --pdb
```

Speed up test development (reuse database):
```bash
docker compose -f docker-compose.ci.yml run --rm django python manage.py test --keepdb
```

Run pytest (alternative test runner):
```bash
docker compose -f docker-compose.ci.yml run --rm django pytest --ds=config.settings.test --reuse-db
```

Django shell:
```bash
docker compose exec django python manage.py shell
```

Create superuser:
```bash
docker compose run --rm django python manage.py createsuperuser
```

Create demo project with synthetic data:
```bash
docker compose run --rm django python manage.py create_demo_project
```

Generate OpenAPI schema:
```bash
docker compose run --rm django python manage.py spectacular --api-version 'api' --format openapi --file ami-openapi-schema.yaml
```

### Frontend (React + TypeScript)

Located in `ui/` directory. Run locally (requires matching Node version):
```bash
cd ui
nvm install  # Install Node version from .nvmrc
yarn install
yarn start   # Development server on port 3000
```

Build production bundle:
```bash
cd ui
yarn build
```

Run tests:
```bash
cd ui
yarn test
```

Lint and format:
```bash
cd ui
yarn lint
yarn format
```

### ML Processing Services

Start example processing service:
```bash
docker compose -f processing_services/example/docker-compose.yml up -d
```

Register in Antenna UI as: `http://ml_backend_example:2000`

## Architecture

### High-Level Structure

```
SOURCE IMAGES (uploaded to S3/MinIO)
        ↓
   DEPLOYMENTS (monitoring stations)
        ↓
   EVENTS (temporal grouping)
        ↓
   JOBS (ML processing tasks → Celery)
        ↓
PROCESSING SERVICE (FastAPI backend)
        ↓
   DETECTIONS (bounding boxes)
        ↓
   CLASSIFICATIONS (species labels)
        ↓
   OCCURRENCES (validated observations)
        ↓
UI GALLERY (real-time updates)
```

### Core Django Apps

1. **ami.main** - Domain models and core workflow
   - `Project`: Top-level organizational unit with multiple deployments
   - `Deployment`: Monitoring station (device + site + location)
   - `Event`: Temporal grouping of images (e.g., nightly capture session)
   - `SourceImage`: Raw image from monitoring station
   - `Detection`: Bounding box from ML pipeline
   - `Classification`: Species label assigned to detection
   - `Occurrence`: Validated observation combining detections/classifications
   - `Taxon`: Species taxonomy with hierarchical ranks

2. **ami.ml** - ML orchestration
   - `Pipeline`: Named ML workflow (e.g., detector + classifier)
   - `Algorithm`: Individual ML model
   - `ProcessingService`: Remote/local ML backend endpoint
   - `ProjectPipelineConfig`: Per-project ML configuration

3. **ami.jobs** - Asynchronous job management
   - `Job`: Tracks ML processing jobs with real-time progress
   - `JobProgress`: Nested progress tracking with stages (Pydantic model)

4. **ami.users** - Authentication with token-based auth (djoser)

5. **ami.exports** - Data export to various formats

### ML Pipeline Flow

When a user triggers ML processing:

1. `Job` created with selected `Pipeline` and image IDs
2. Celery task queued (`ami.jobs.tasks.run_job`)
3. Worker calls `pipeline.filter_processed_images()` to skip already-processed images
4. `pipeline.process_images()` sends batch request to `ProcessingService` API endpoint
5. Processing service returns `PipelineResultsResponse` (Pydantic schema)
6. Results saved to database via `pipeline.save_results()`
7. UI polls job status for real-time progress updates

Key files:
- `ami/ml/models/pipeline.py` - Core pipeline orchestration logic
- `ami/ml/orchestration/pipelines.py` - Pipeline selection logic
- `ami/ml/tasks.py` - Celery tasks for ML processing
- `ami/jobs/models.py` - Job and progress tracking
- `ami/ml/schemas.py` - Pydantic schemas for API contract with processing services

### Processing Service Integration

Processing services are FastAPI applications that implement the AMI ML API contract:

**Endpoints:**
- `GET /info` - Returns available pipelines, algorithms, and category maps
- `GET /livez` - Liveness check
- `GET /readyz` - Readiness check (may trigger model loading)
- `POST /process` - Process images with specified pipeline

**API Contract:**
- Request: `PipelineRequest` with image URLs, existing detections, config overrides
- Response: `PipelineResultsResponse` with detections, classifications, metadata

**Health Checks:**
- Cached status with 3 retries and exponential backoff (0s, 2s, 4s)
- Celery Beat task runs periodic checks (`ami.ml.tasks.check_processing_services_online`)
- Status stored in `ProcessingService.last_seen_live` boolean field
- Async/pull-mode services update status via `mark_seen()` when they register pipelines
- UI shows red/green indicator based on cached status

Location: `processing_services/` directory contains example implementations

### Celery Task Queue

**Broker & Result Backend:** RabbitMQ

**Key Tasks:**
- `ami.jobs.tasks.run_job` - Main ML processing workflow
- `ami.ml.tasks.process_source_images_async` - Batch image processing
- `ami.ml.tasks.create_detection_images` - Generate cropped images from detections
- `ami.ml.tasks.check_processing_services_online` - Periodic health checks (Beat)
- `ami.ml.tasks.remove_duplicate_classifications` - Cleanup task

**Monitoring:** Flower UI available at http://localhost:5555

### Frontend Architecture

**Stack:** React 18 + TypeScript + Vite + TanStack React Query + Tailwind CSS

**Key Directories:**
- `ui/src/pages/` - Page components mapped to routes
- `ui/src/components/` - Reusable React components
- `ui/src/data-services/hooks/` - React Query hooks for API calls
- `ui/src/data-services/models/` - TypeScript interfaces

**State Management:** TanStack React Query handles all server state (caching, refetching, optimistic updates)

**API Proxy:** In development, Vite proxies `/api` requests to Django backend (configured via `API_PROXY_TARGET` env var)

### Permissions & Visibility

- **django-guardian** provides object-level permissions
- Draft projects only visible to owner, members, and superusers
- Custom QuerySet methods: `.visible_for_user()`, `.filter_by_user()`
- Token-based authentication via djoser
- Frontend checks permissions via API endpoints

### Database Notes

- PostgreSQL with ArrayField support (used for storing detection metadata)
- Pydantic models stored in JSONB fields via django-pydantic-field
- Custom managers and QuerySets for filtering by user permissions

## Database Schema & Query Patterns

Full reference moved to dedicated docs — load on demand:

- `docs/claude/reference/query-patterns.md` — model relationship table, composite indexes, prefetch/select_related patterns, the full custom QuerySet method catalog, and query anti-patterns.
- `.agents/DATABASE_SCHEMA.md` — visual ERD (Mermaid) organized by domain layers.

Always-on rules (the most common review findings in this repo's history):

- **Always filter by `project` first** on Occurrence/SourceImage/Event queries — the composite indexes lead with it, and it enforces visibility.
- **Use the custom QuerySet methods** (`apply_default_filters()`, `with_taxa_count()`, `visible_for_user()`, etc.) instead of reimplementing filters — see the catalog in query-patterns.md.
- **Never materialize unbounded querysets** (`list(qs)`, Python-side aggregation over rows). Use SQL-side `aggregate()`, annotations, or subqueries — production projects have >100k occurrences.
- **No queries inside loops.** Batch with `__in`, `prefetch_related`, or subqueries.

## Code hygiene: look for opportunities

Several people and agent sessions add features here in parallel. Keep half an eye out while working, and say what you find. Whatever this change itself left behind is this PR's job, not future work: a ticket is for debt you found but did not create, or a cleanup genuinely too large to ride along. A branch filing several tickets for its own leftovers is not finished. The established practice behind each line, the measured hotspots, the module precedents and the scan commands that work here are in `docs/claude/reference/code-hygiene.md`.

- **DRY, at the rule of three.** A constant, label, threshold or helper defined twice drifts; by the third, extract. Search for the behaviour, not the name: the duplicate helper is called something else, which is also why one concept deserves one word across the repo, and a rename when the concept changes. DRY is about knowledge, not characters: two blocks that look alike but encode different decisions stay apart, and the wrong abstraction costs more than the duplication.
- **Don't let spaghetti start.** `if`-chains on repeated string keys want an enum or small registry (precedent: `ami/ml/post_processing/registry.py`). Several ways to do one action want an inventory and one survivor. A shared component taking a feature-specific prop wants the feature's own component or flag.
- **Find the existing home** before adding a module, map, list or doc section, and grep the whole repo for it, not just the sibling files. But a 5,000-line module is not a home (`ami/main/models.py` is one): when a new module or subpackage is the right answer, propose it, with a name that says what it owns and a boundary that matches how large Django apps are usually split. `ami.main` models do not import `ami.ml` or `ami.jobs`; the current exceptions are listed in the reference doc.
- **Design it twice.** When a PR introduces a model, module, API shape or UI component, sketch two or three layouts (where each piece lives, what it is called, which way imports run, which existing component it extends) and pick one for maintainability and for how pleasant it will be to work in, not for how close it is to the first draft. Redo this at the end of review against `main`: after several rounds a branch treats its own layout as fixed, but to `main` all of it is new, and moving it later costs every stacked branch a rebase.
- **Watch what is getting long:** a file that has stopped having one subject, a PR that outgrew its title. Split at a real seam, or ticket it; don't force one.
- **Tests earn their place at merge, not while writing.** Cut what another test already proves at the same layer, and rewrite the ones whose name overclaims. Measure before blaming count: per-test fixtures, real network calls and `TransactionTestCase` are what grow this suite (#1481). Before a PR leaves draft, check its tests for redundant and slow ones with the steps in `docs/claude/reference/code-hygiene.md`.
- **Comments: the rule, the one reason, and a link** (`See #NNNN` or a doc path). Short, not terse. Write them against `main`, not against round three of the PR: a shouted `NOT` is usually arguing with a version only this branch ever had.
- **Don't let newest win.** A new feature is another note in the chord: slot it into the existing order, default off or collapsed, rather than at the top of a surface that serves several others.
- **Is a failure being swallowed?** An `except: pass`, a silent `continue` or an empty `catch` turns a bug into "nothing happens": a delete that fails silently looks like a button that does nothing. Surface the error, or say in one line why ignoring it is safe.
- **Measure, don't eyeball.** Before calling an area clean, run the cheap scans (largest files, duplicate blocks, dead code, new code with no caller) rather than judging from the files you happened to open.
- **Leave it cleaner than you found it,** without gold-plating: dead code and stale comments go now; understand something before deleting it; a cleanup big enough to stand alone gets its own PR. Deployment-specific values belong in `config/settings/` via `env(...)` with a default, never hard-coded.

## Definition of Done — Checklists

These map 1:1 to the most frequent review findings across this repo's history. Run through the matching checklist before opening a PR.

### Any new or changed API endpoint / queryset

- [ ] Permissions: viewset sets `require_project` explicitly (`ProjectMixin`, `ami/base/views.py`); object access goes through `get_object()` / `check_object_permissions()` — never a raw pk lookup.
- [ ] Permission matrix test: member / non-member / anonymous / superuser (template: `ami/main/tests.py:1532`).
- [ ] Default filters: occurrence-related querysets go through `apply_default_filters(project, request)`. Grep call sites of the filter the new code path *should* be using and confirm it does — this bug class is invisible in the diff.
- [ ] No PII in serializers: nested user serializers expose name/image only — never `email`.
- [ ] Every query param parsed via `SingleParamSerializer` (`ami/base/serializers.py`) or `url_boolean_param` (`ami/utils/fields.py`) so invalid input returns 400, not 500. Test the `?param=abc` case.
- [ ] Aggregation happens in SQL. Add an `assertNumQueries` test with a **multi-row** fixture — single-row fixtures cannot catch N+1. Assert strict `==` between a small and a large case rather than pinning an exact total, which can hide a known N+1 (example: `test_query_count_does_not_grow_with_the_number_of_jobs` in `ami/jobs/tests/test_jobs.py`).
- [ ] Per-row permissions: `DefaultSerializer` resolves the user's object permissions for **every row** it serializes (a project lookup, Guardian `get_perms`, and custom job permissions), so a new list, nested, or dropdown serializer silently costs several queries per row. A serializer that does not need permissions overrides `get_permissions` to return an empty list (`ClassificationNestedSerializer`); one that does caches them once per request (`TaxaListSerializer.get_permissions`). Cachalot hides the repeats in manual testing, so pin it with a test, with cachalot disabled, that the query count is the same at two list sizes (example: `test_query_count_does_not_grow_with_the_number_of_jobs` in `ami/jobs/tests/test_jobs.py`, added in #1471).
- [ ] Reuse existing patterns before writing new ones — see `docs/claude/reference/canonical-patterns.md`.

### Any model change

- [ ] Migration included in this PR (`makemigrations --check --dry-run` passes).
- [ ] `update_calculated_fields()` called after bulk operations that affect cached counts.
- [ ] No `print()` or debug code in migrations.

### Frontend change

- [ ] Follow `ui/AGENTS.md` (symlinked as `ui/CLAUDE.md`, auto-loads when editing files under `ui/`).

### Before requesting review (any PR)

- [ ] Self-review the full diff: no WIP debris (commented-out code, stale `noqa`/TODOs, duplicated conditions, typos).
- [ ] The "Code hygiene" lines above checked over the whole branch diffed against `main`, not just the last commit, including the tests the PR adds and any comment written against an earlier round of this PR.
- [ ] Linters pass with the repo's pinned configs (pre-commit hooks; `cd ui && yarn lint` for frontend).
- [ ] PR title and description follow the conventions above — and are refreshed if scope changed during review.
- [ ] Feature spans FE+BE? Agree on the API contract (fields, nesting, lookup keys) in the issue *before* implementing. Mid-review contract renegotiation is the main cause of months-long PRs in this repo.

## Common Development Patterns

### Adding a New API Endpoint

1. Define serializer in `ami/<app>/api/serializers.py`
2. Add ViewSet in `ami/<app>/api/views.py`
3. Register route in `config/api_router.py`
4. Add React Query hook in `ui/src/data-services/hooks/`

### Adding a New ML Pipeline

1. Implement FastAPI service in `processing_services/` (see `example/` for reference)
2. Start service and register endpoint URL in Antenna UI
3. System auto-fetches pipeline configs from `/info` endpoint
4. Link `ProjectPipelineConfig` to enable for specific projects

### Working with Celery Tasks

- Tasks defined in `<app>/tasks.py` files
- Import and call with `.delay()` for async: `run_job.delay(job_id)`
- Use `@shared_task` decorator for all tasks
- Check Flower UI for debugging: http://localhost:5555

### E2E Testing & Monitoring Async Jobs

Run an end-to-end ML job test:
```bash
docker compose -f docker-compose.ci.yml run --rm django python manage.py test_ml_job_e2e \
  --project 18 --dispatch-mode async_api --collection 142 --pipeline "global_moths_2024"
```

For monitoring running jobs (Django ORM, REST API, NATS consumer state, Redis counters, worker logs, etc.), see `docs/claude/reference/monitoring-async-jobs.md`.

### Chaos testing async_api jobs (Redis/NATS fault injection)

Unit tests for the async result handler do not exercise `autoretry_for`, real Celery retry backoff, or the NATS redelivery boundary. For changes to `ami/jobs/tasks.py::process_nats_pipeline_result` or `ami/ml/orchestration/async_job_state.py`, follow the fault-injection runbook in `docs/claude/debugging/chaos-scenarios.md` against a live local stack.

### Running a Single Test

```bash
# Run specific test class
docker compose -f docker-compose.ci.yml run --rm django python manage.py test ami.main.tests.test_models.ProjectTestCase

# Run specific test method
docker compose -f docker-compose.ci.yml run --rm django python manage.py test ami.main.tests.test_models.ProjectTestCase.test_project_creation

# Run with pattern matching
docker compose -f docker-compose.ci.yml run --rm django python manage.py test -k test_detection
```

### Pre-commit Hooks

Install pre-commit to run linting/formatting before commits:
```bash
pip install pre-commit
pre-commit install
```

Hooks run: black (Python formatter), eslint (JS/TS linter), prettier (JS/TS formatter)

### Non-Docker Development Commands

For local development outside Docker:

**Python formatting and linting:**
```bash
black .                          # Format code (119 char line length)
isort --profile=black .          # Sort imports
mypy .                           # Type checking (Django and DRF plugins configured)
flake8 .                         # Linting
pylint ami/                      # Additional linting with Django-specific plugins
```

**Frontend:**
```bash
cd ui
npm run build                    # Production build
```

## Testing Conventions

- **Test settings**: Use `--ds=config.settings.test` for pytest. Tests use in-memory database with `--reuse-db` option for faster iteration.

- **Media storage**: Tests automatically configure temporary media storage via `media_storage` fixture.

- **Factory pattern**: Use `UserFactory()` and other factories from `ami/*/tests/factories.py` for test data creation instead of manual model instantiation.

## Important File Locations

- `ami/main/models.py` (~5,500 lines) - Core domain models
- `ami/main/models_future/filters.py` - Core filtering utilities (build_occurrence_default_filters_q)
- `ami/ml/models/pipeline.py` - ML pipeline orchestration
- `ami/ml/orchestration/processing.py` - Image processing workflow
- `ami/utils/requests.py` - HTTP utilities with retry logic
- `config/settings/base.py` - Django settings
- `config/celery_app.py` - Celery configuration
- `docker-compose.yml` - Local development stack
- `ui/src/pages/` - React page components
- `processing_services/README.md` - Guide for adding custom ML pipelines

**Agent reference docs (load on demand):**

- `docs/claude/INDEX.md` - Index of all agent docs (reference, runbooks, plans)
- `docs/claude/reference/canonical-patterns.md` - Existing helpers/patterns to reuse, with file:line refs
- `docs/claude/reference/code-hygiene.md` - Measured hotspots, module precedents to follow when splitting them, import direction, where configuration lives, the measured causes of the slow test suite, and scan commands that work here
- `docs/claude/reference/query-patterns.md` - DB schema table, indexes, prefetch patterns, QuerySet method catalog
- `.agents/DATABASE_SCHEMA.md` - Visual ERD (Mermaid)
- `.agents/USER_PERMISSION_ROLES.md` - Permission roles reference
- `ui/AGENTS.md` (symlinked as `ui/CLAUDE.md`) - Frontend conventions (i18n, types, mutations, naming, active lint rules)

## Automated Review Bots (CodeRabbit, Copilot)

- Bots flag lint rules that are **not in this repo's configs** (e.g. Stylelint rules — this repo has no Stylelint config). Check the actual config (`ui/.eslintrc.json`, `ui/.prettierrc.json`, `setup.cfg`) before "fixing" a bot finding.
- Bots are sometimes wrong. Verify empirically (library source, quick test) before implementing a suggestion; push back in the thread with evidence instead of blindly applying it.
- CodeRabbit skips reviews on PRs with more than ~150 changed files — another reason to split large PRs.

## Known Technical Debt & Areas for Improvement

1. **Model File Size** - `ami/main/models.py` is very large (~5,500 lines, with `ami/main/tests.py` at ~8,700) containing model definitions, business logic, processing orchestration, and helper functions. Splitting it is wanted; `docs/claude/reference/code-hygiene.md` lists the subpackage arrangements already used elsewhere in the repo.

2. **Processing Logic Extraction** - Functions like `process_single_source_image()` and `group_images_into_events()` should be moved from models to dedicated service modules (e.g., `ami/ml/orchestration/`, `ami/main/services/`).

3. **Test Coverage** - Many complex methods lack comprehensive tests. Priority areas include ML pipeline orchestration and occurrence determination logic.

4. **Documentation** - Limited inline documentation for complex business logic, especially around filtering and determination calculations.

5. **API Design** - Some functions have too many responsibilities and could benefit from refactoring into smaller, more focused units.

## Local URLs

- Primary UI: http://localhost:4000
- API Browser: http://localhost:8000/api/v2/
- Django Admin: http://localhost:8000/admin/
- OpenAPI Docs: http://localhost:8000/api/v2/docs/
- MinIO UI: http://minio:9001
- Flower (Celery): http://localhost:5555

**Default Credentials:**
- Email: `antenna@insectai.org`
- Password: `localadmin`

## Hosts File Configuration

Add to `/etc/hosts` for local MinIO access:
```
127.0.0.1 minio
127.0.0.1 django
```

This allows the same image URLs to work in both browser and backend containers.
