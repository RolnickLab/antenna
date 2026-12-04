"""API responses resolve the caller's permissions once per project per request, not once per object. See #1430."""

import datetime
from unittest import mock

from django.contrib.auth.models import AnonymousUser
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIRequestFactory, APITestCase

from ami.base.permissions import get_permission_checker, request_has_role
from ami.jobs.models import Job, MLJob
from ami.main.api.serializers import MinimalEventNestedSerializer
from ami.main.models import Detection, Identification, Occurrence, Project, SourceImageCollection, Taxon
from ami.ml.serializers import MinimalCategoryMapNestedSerializer
from ami.tests.fixtures.main import create_captures, create_occurrences, create_taxa, setup_test_project
from ami.tests.fixtures.queries import no_query_cache
from ami.users.models import User
from ami.users.roles import BasicMember, Identifier, ProjectManager

PERMISSION_TABLES = ("guardian_", "auth_permission", "auth_group", 'from "main_project"')


def build_project(rows: int, member: User, manager: User, identifier: User | None = None) -> Project:
    """A project with `rows` captures, occurrences (each with one identification by each member),
    capture sets and jobs, plus one plain member and one project manager."""
    project, deployment = setup_test_project(reuse=False)
    project.members.add(member)
    ProjectManager.assign_user(manager, project)
    if identifier:
        Identifier.assign_user(identifier, project)
    create_taxa(project)
    create_captures(deployment, num_nights=rows, images_per_night=1)
    create_occurrences(deployment, num=rows, taxon=Taxon.objects.get(name="Vanessa cardui"))
    for occurrence in Occurrence.objects.filter(project=project):
        for user in (member, manager):
            Identification.objects.create(occurrence=occurrence, user=user, taxon=occurrence.determination)
    for i in range(rows):
        SourceImageCollection.objects.create(project=project, name=f"Capture set {i}", method="random")
        Job.objects.create(project=project, name=f"Job {i}")
    # An ML job, so the job-type-specific custom permissions are exercised too.
    Job.objects.create(project=project, name="ML job", job_type_key=MLJob.key)
    return project


class ListPermissionsTestBase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.member = User.objects.create_user(email="list-perms-member@insectai.org")
        cls.manager = User.objects.create_user(email="list-perms-manager@insectai.org")
        cls.identifier = User.objects.create_user(email="list-perms-identifier@insectai.org")
        cls.outsider = User.objects.create_user(email="list-perms-outsider@insectai.org")
        cls.superuser = User.objects.create_superuser(email="list-perms-super@insectai.org", password="unused")

    def get_as(self, user: User | None, url: str):
        self.client.force_authenticate(user)
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200, response.content[:500])
        return response.json()


class ListPermissionQueryCountTests(ListPermissionsTestBase):
    """A list page costs the same number of queries for 2 rows as for 5.

    Measured as a plain member, because a superuser takes a shorter permission path and hides the
    per-row cost. The first request of the class warms process-wide caches (content types) on its own
    project, so both measured requests start from the same state.
    """

    # endpoint name -> URL template, and the expected (2 rows, 5 rows) query counts.
    ENDPOINTS = {
        "captures": ("/api/v2/captures/?project_id={}&with_detections=true&with_counts=true", (17, 17)),
        "capture sets": ("/api/v2/captures/collections/?project_id={}", (9, 9)),
        "events": ("/api/v2/events/?project_id={}", (12, 12)),
        "jobs": ("/api/v2/jobs/?project_id={}", (8, 8)),
        "detections": ("/api/v2/detections/?project_id={}", (8, 8)),
        # Still grows by two queries a row from loading taxon parents, which is not a permission lookup.
        "occurrences": ("/api/v2/occurrences/?project_id={}", (21, 27)),
    }

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.warmup = build_project(1, cls.member, cls.manager)
        cls.small = build_project(2, cls.member, cls.manager)
        cls.large = build_project(5, cls.member, cls.manager)

    def count_queries(self, url: str) -> tuple[int, int, int]:
        """Return (total queries, permission-related queries, rows) for one request as the member."""
        self.client.force_authenticate(self.member)
        # The query log is a deque capped at 9,000 entries; once full, CaptureQueriesContext reports 0.
        connection.queries_log.clear()
        with no_query_cache(), CaptureQueriesContext(connection) as ctx:
            response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        permission_queries = [
            q for q in ctx.captured_queries if any(table in q["sql"].lower() for table in PERMISSION_TABLES)
        ]
        return len(ctx.captured_queries), len(permission_queries), len(response.json()["results"])

    def test_api_responses_never_fall_back_to_a_fresh_checker(self):
        """A serializer that forgets to pass the request's checker goes back to one lookup per object."""
        urls = [url.format(self.large.pk) for url, _ in self.ENDPOINTS.values()]
        urls += ["/api/v2/projects/", f"/api/v2/taxa/lists/?project_id={self.large.pk}"]
        urls.append(f"/api/v2/occurrences/{Occurrence.objects.filter(project=self.large).first().pk}/")
        for user in (self.member, self.superuser, None):
            self.client.force_authenticate(user)
            for url in urls:
                with self.subTest(url=url, user=user), mock.patch(
                    "ami.base.models.fallback_permission_checker", side_effect=AssertionError("no request checker")
                ), mock.patch(
                    "ami.base.permissions.fallback_permission_checker",
                    side_effect=AssertionError("no request checker"),
                ):
                    self.assertEqual(self.client.get(url).status_code, 200)

    def test_list_endpoints_do_not_look_up_permissions_per_row(self):
        for name, (url, expected) in self.ENDPOINTS.items():
            with self.subTest(endpoint=name):
                self.count_queries(url.format(self.warmup.pk))
                small_total, small_perms, small_rows = self.count_queries(url.format(self.small.pk))
                large_total, large_perms, large_rows = self.count_queries(url.format(self.large.pk))
                self.assertLess(small_rows, large_rows, "the fixture must return more rows for the larger project")
                self.assertEqual(small_perms, large_perms, "permission lookups grew with the number of rows")
                self.assertEqual((small_total, large_total), expected)

    def test_project_list_resolves_permissions_for_the_page_at_once(self):
        """Each row of the project list is a different project, so a per-project cache alone would not help."""
        url = f"/api/v2/projects/?user_id={self.member.pk}"
        self.count_queries(url)
        small_total, _, small_rows = self.count_queries(url)
        for _ in range(3):
            setup_test_project(reuse=False)[0].members.add(self.member)
        large_total, _, large_rows = self.count_queries(url)
        self.assertEqual((small_rows, large_rows), (3, 6))
        self.assertEqual((small_total, large_total), (8, 8))


class NestedPermissionQueryCountTests(ListPermissionsTestBase):
    """A detail response with many nested objects looks up permissions as often as one with few."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.project = build_project(1, cls.member, cls.manager)
        cls.occurrence = Occurrence.objects.get(project=cls.project)

    def add_detections(self, count: int):
        source_image = self.occurrence.detections.first().source_image
        for i in range(count):
            detection = Detection.objects.create(
                source_image=source_image, occurrence=self.occurrence, bbox=[0.1, 0.1, 0.2, 0.2], path=f"d{i}.jpg"
            )
            detection.classifications.create(
                taxon=self.occurrence.determination, score=0.5, timestamp=datetime.datetime.now()
            )

    def permission_queries(self) -> int:
        self.client.force_authenticate(self.member)
        connection.queries_log.clear()
        with no_query_cache(), CaptureQueriesContext(connection) as ctx:
            response = self.client.get(f"/api/v2/occurrences/{self.occurrence.pk}/")
        self.assertEqual(response.status_code, 200)
        sql = [q["sql"].lower() for q in ctx.captured_queries]
        return len([q for q in sql if any(table in q for table in PERMISSION_TABLES)])

    def test_occurrence_detail_does_not_look_up_permissions_per_detection(self):
        self.permission_queries()
        few = self.permission_queries()
        self.add_detections(5)
        self.assertEqual(self.permission_queries(), few)


class ListPermissionMatrixTests(ListPermissionsTestBase):
    """`user_permissions` in list responses, per role, so caching the lookups cannot change what a user sees."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.project = build_project(2, cls.member, cls.manager, cls.identifier)
        other_manager = User.objects.create_user(email="list-perms-other-manager@insectai.org")
        cls.other_project = build_project(1, cls.outsider, other_manager)

    def roles(self) -> dict[str, User | None]:
        return {
            "anonymous": None,
            "non-member": self.outsider,
            "member": self.member,
            "identifier": self.identifier,
            "manager": self.manager,
            "superuser": self.superuser,
        }

    def assert_row_permissions(self, url: str, expected: dict[str, set[str]]):
        for role, user in self.roles().items():
            with self.subTest(url=url, role=role):
                results = self.get_as(user, url.format(self.project.pk))["results"]
                self.assertTrue(results)
                for row in results:
                    self.assertEqual(set(row["user_permissions"]), expected[role])

    def test_captures(self):
        manager_perms = {"delete", "update", "star", "run_single_image_ml_job"}
        self.assert_row_permissions(
            "/api/v2/captures/?project_id={}&with_detections=true&with_counts=true",
            {
                "anonymous": set(),
                "non-member": set(),
                "member": {"star", "run_single_image_ml_job"},
                "identifier": {"star", "run_single_image_ml_job"},
                "manager": manager_perms,
                "superuser": manager_perms,
            },
        )

    def test_capture_sets(self):
        manager_perms = {"delete", "update", "populate"}
        self.assert_row_permissions(
            "/api/v2/captures/collections/?project_id={}",
            {
                "anonymous": set(),
                "non-member": set(),
                "member": set(),
                "identifier": set(),
                "manager": manager_perms,
                "superuser": manager_perms,
            },
        )

    def test_jobs(self):
        """Jobs of the default type report CRUD actions only; ML jobs add their job-type actions."""
        member_ml = {"run_single_image"}
        manager_ml = {"update", "run", "run_single_image"}
        superuser_ml = {"delete", "update", "run", "run_single_image"}
        expected = {
            "anonymous": (set(), set()),
            "non-member": (set(), set()),
            "member": (set(), member_ml),
            "identifier": (set(), member_ml),
            "manager": ({"update"}, manager_ml),
            "superuser": ({"delete", "update"}, superuser_ml),
        }
        for role, user in self.roles().items():
            with self.subTest(role=role):
                rows = self.get_as(user, f"/api/v2/jobs/?project_id={self.project.pk}")["results"]
                by_type = {(row["job_type"]["key"], frozenset(row["user_permissions"])) for row in rows}
                default_perms, ml_perms = expected[role]
                self.assertEqual(by_type, {("unknown", frozenset(default_perms)), (MLJob.key, frozenset(ml_perms))})

    def test_events(self):
        self.assert_row_permissions(
            "/api/v2/events/?project_id={}",
            {
                "anonymous": set(),
                "non-member": set(),
                "member": set(),
                "identifier": set(),
                "manager": set(),
                "superuser": {"delete", "update"},
            },
        )

    def test_occurrences_and_their_identifications(self):
        url = "/api/v2/occurrences/?project_id={}"
        self.assert_row_permissions(
            url,
            {
                "anonymous": set(),
                "non-member": set(),
                "member": set(),
                "identifier": {"update"},
                "manager": {"update"},
                "superuser": {"update"},
            },
        )
        # Only the author or a project manager may delete an identification.
        for role, user in self.roles().items():
            with self.subTest(role=role, nested="identifications"):
                for row in self.get_as(user, url.format(self.project.pk))["results"]:
                    for identification in row["identifications"]:
                        is_author = user is not None and identification["user"]["id"] == user.pk
                        can_delete = role == "manager" or is_author
                        self.assertEqual(set(identification["user_permissions"]), {"delete"} if can_delete else set())

    def test_projects(self):
        url = "/api/v2/projects/"
        expected = {
            "anonymous": set(),
            "non-member": set(),
            "member": set(),
            "identifier": set(),
            "manager": {"delete", "update"},
            "superuser": {"add", "change", "delete", "update"},
        }
        for role, user in self.roles().items():
            with self.subTest(role=role):
                rows = {row["id"]: set(row["user_permissions"]) for row in self.get_as(user, url)["results"]}
                self.assertEqual(rows[self.project.pk], expected[role])
                # The manager's role on one project must not leak onto the next row.
                other = expected[role] if role == "superuser" else set()
                self.assertEqual(rows[self.other_project.pk], other)


class PermissionCheckerScopeTests(TestCase):
    def test_checker_is_shared_within_a_request_and_rebuilt_for_another_user(self):
        user = User.objects.create_user(email="checker-scope@insectai.org")
        request = APIRequestFactory().get("/")
        request.user = user
        checker = get_permission_checker(request)
        self.assertIs(get_permission_checker(request), checker)

        request.user = AnonymousUser()
        self.assertIsNot(get_permission_checker(request), checker)

        other_request = APIRequestFactory().get("/")
        other_request.user = user
        self.assertIsNot(get_permission_checker(other_request), checker)

    def test_role_change_within_a_request_is_seen_by_later_lookups(self):
        """A view that grants or revokes a role and then serializes must report the new permissions."""
        project, _ = setup_test_project(reuse=False)
        user = User.objects.create_user(email="checker-role-change@insectai.org")
        request = APIRequestFactory().get("/")
        request.user = user
        update = Project.Permissions.UPDATE_PROJECT

        self.assertNotIn(update, get_permission_checker(request).get_perms(project))
        ProjectManager.assign_user(user, project)
        self.assertIn(update, get_permission_checker(request).get_perms(project))
        self.assertTrue(request_has_role(request, ProjectManager, project))

        ProjectManager.unassign_user(user, project)
        BasicMember.assign_user(user, project)
        self.assertNotIn(update, get_permission_checker(request).get_perms(project))
        self.assertFalse(request_has_role(request, ProjectManager, project))

    def test_permission_change_drops_cached_answers_again_on_commit(self):
        """A request that read the old rows while the change was uncommitted must not keep them."""
        from ami.base import permissions

        before = permissions._permissions_generation
        with self.captureOnCommitCallbacks(execute=False) as callbacks:
            permissions.mark_permissions_changed()
        self.assertEqual(permissions._permissions_generation, before + 1)
        for callback in callbacks:
            callback()
        self.assertEqual(permissions._permissions_generation, before + 2)

    def test_minimal_nested_references_need_no_queries(self):
        """A minimal nested reference is a placeholder built from an id, so it has no project to look up."""
        request = APIRequestFactory().get("/")
        request.user = User.objects.create_user(email="minimal-nested@insectai.org")
        for serializer_class in (MinimalEventNestedSerializer, MinimalCategoryMapNestedSerializer):
            with self.subTest(serializer=serializer_class.__name__):
                serializer = serializer_class(context={"request": request})
                # The same placeholder MinimalNestedModelSerializer.to_representation builds from an id.
                placeholder = serializer.Meta.model(pk=1)
                with no_query_cache(), self.assertNumQueries(0):
                    data = serializer.get_permissions(instance=placeholder, instance_data={})
                self.assertEqual(data["user_permissions"], [])
