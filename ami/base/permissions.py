from __future__ import annotations

import logging
import typing

from django.contrib.auth.models import AbstractBaseUser, AnonymousUser, User
from guardian.core import ObjectPermissionChecker
from guardian.shortcuts import get_perms
from rest_framework import permissions

from ami.main.models import BaseModel

logger = logging.getLogger(__name__)


def is_active_staff(user: User) -> bool:
    return bool(
        user.is_authenticated and user.is_staff and user.is_active,
    )


class IsActiveStaffOrReadOnly(permissions.BasePermission):
    """
    The request is by a staff member, or is a read-only request.
    """

    def has_permission(self, request, view):
        return bool(
            request.method in permissions.SAFE_METHODS
            or request.user
            and request.user.is_authenticated
            and is_active_staff(request.user)  # type: ignore # @TODO why?
        )


def filter_permissions(permissions, model_name):
    """Filter and extract only the action part of `action_modelname`"""

    filtered_permissions = {
        perm.split("_")[0]  # Extract "action" from "action_modelname"
        for perm in permissions
        if perm.endswith(f"_{model_name}")  # Ensure it matches the model
    }
    return filtered_permissions


def get_permission_checker(request) -> ObjectPermissionChecker:
    """
    Return one django-guardian permission checker for the request's user, reused for the whole request.

    The checker remembers each project's permissions after the first lookup, so a list response
    resolves them once per project instead of once per row. It is stored on the request, so what it
    remembers cannot outlive the request or reach another user; a role changed later in the same
    request is not seen by lookups already made. See #1430.
    """
    user = request.user
    cached: tuple[typing.Any, ObjectPermissionChecker] | None = getattr(request, "_permission_checker", None)
    if cached is None or cached[0] is not user:
        cached = (user, ObjectPermissionChecker(user))
        request._permission_checker = cached
    return cached[1]


def prefetch_project_permissions(request, projects: typing.Iterable) -> None:
    """
    Load the request user's permissions on many projects at once, for lists whose rows span projects.

    Fills the request's checker (see `get_permission_checker`) with two queries in total, where a
    lazy lookup would cost two queries for each project on the page.
    """
    projects = list(projects)
    if projects:
        get_permission_checker(request).prefetch_perms(projects)


def request_has_role(request, role, instance: BaseModel) -> bool:
    """
    Return whether the request's user holds `role` on the instance's project, checked once per project.

    `Role.has_role` runs a query on every call; this caches the answer on the request beside the
    permission checker, so nested rows on the same project share one lookup.
    """
    project_pk = instance.get_project_pk()
    if project_pk is None:
        return False
    cache: dict = getattr(request, "_role_cache", None) or {}
    request._role_cache = cache
    key = (request.user.pk, role, project_pk)
    if key not in cache:
        cache[key] = role.has_role(request.user, instance.get_project())
    return cache[key]


def add_object_level_permissions(
    user: AbstractBaseUser | AnonymousUser,
    instance: BaseModel,
    response_data: dict,
    checker: ObjectPermissionChecker | None = None,
) -> dict:
    """
    Adds object-level permissions to the response data for a given user and instance.
    This function updates the `response_data` dictionary with the permissions that the
    specified `user` has on the given `instance`'s project.

    Pass the request's checker (`get_permission_checker`) so rows on the same project share a lookup.
    """

    permissions = response_data.get("user_permissions", set())
    if isinstance(instance, BaseModel):
        permissions.update(instance.get_user_object_permissions(user, checker))
    response_data["user_permissions"] = list(permissions)
    return response_data


def add_collection_level_permissions(
    user: User | None, response_data: dict, model, project, checker: ObjectPermissionChecker | None = None
) -> dict:
    """Add collection-level permissions to the response data for a list view.

    This function modifies the `response_data` dictionary to include user permissions
    for creating new objects of the specified model type. If the user is logged in and
    is an active staff member, or if the user has create_model permission, the
    "create" permission is added to the `user_permissions` set in the `response_data`.
    """

    logger.debug(f"add_collection_level_permissions model {model.__name__}, {type(model)} ")
    permissions = response_data.get("user_permissions", set())
    if user and user.is_superuser:
        permissions.add("create")
    if user and project:
        checker = checker or ObjectPermissionChecker(user)
        if f"create_{model.__name__.lower()}" in checker.get_perms(project):
            permissions.add("create")
    response_data["user_permissions"] = list(permissions)
    return response_data


def add_m2m_object_permissions(
    user, instance, project, response_data: dict, project_perms: set[str] | None = None
) -> dict:
    """
    Add object-level permissions for models with an M2M relationship to Project.

    The default permission resolution (BaseModel._get_object_perms) relies on
    get_project(), which returns None for M2M-to-Project models (TaxaList, etc.)
    because there's no single owning project. This function resolves permissions
    against a specific project from the request context instead.

    Validates that the instance actually belongs to the given project before
    granting any permissions (prevents cross-project permission leaks); uses
    `instance.projects`'s prefetch cache when the caller populated one.

    The prefetch cache must hold the unfiltered relation: a filtered
    `Prefetch("projects", queryset=...)` would narrow the check and deny
    permissions the user really has.

    `project_perms` lets a caller pass the user's permissions on `project`,
    already resolved (for example from `get_permission_checker`); pass None
    to look them up here.

    This is a temporary approach for the M2M permission gap described in #1120.
    Once that issue is resolved, this should be replaced by a generic permission
    class (Pattern B: Bare M2M) that handles TaxaList, Taxon, ProcessingService,
    Pipeline, and other M2M-to-Project models uniformly.
    """
    perms = set(response_data.get("user_permissions", []))

    if not project:
        response_data["user_permissions"] = list(perms)
        return response_data

    if "projects" in getattr(instance, "_prefetched_objects_cache", {}):
        is_member = any(p.pk == project.pk for p in instance.projects.all())
    else:
        is_member = instance.projects.filter(pk=project.pk).exists()

    if not is_member:
        response_data["user_permissions"] = list(perms)
        return response_data

    if user.is_superuser:
        perms.update(["update", "delete"])
    else:
        model_name = instance._meta.model_name
        all_perms = project_perms if project_perms is not None else get_perms(user, project)
        for perm in all_perms:
            if perm.endswith(f"_{model_name}"):
                action = perm.split("_", 1)[0]
                if action in {"update", "delete"}:
                    perms.add(action)

    response_data["user_permissions"] = list(perms)
    return response_data


class IsProjectMemberOrReadOnly(permissions.BasePermission):
    """
    Safe methods are allowed for everyone.
    Unsafe methods (POST, PUT, PATCH, DELETE) require the requesting user to be
    a member of the active project (resolved via ProjectMixin.get_active_project).
    """

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True

        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.is_superuser:  # type: ignore[union-attr]
            return True

        # view must provide get_active_project (i.e. use ProjectMixin)
        get_active_project = getattr(view, "get_active_project", None)
        if not get_active_project:
            return False

        project = get_active_project()
        if not project:
            return False

        return project.members.filter(pk=request.user.pk).exists()


class ObjectPermission(permissions.BasePermission):
    """
    Generic permission class that delegates to the model's `check_permission(user, action)` method.
    """

    def has_permission(self, request, view):
        return True  # Always allow — object-level handles actual checks

    def has_object_permission(self, request, view, obj: BaseModel):
        return obj.check_permission(request.user, view.action)


class ProjectPipelineConfigPermission(ObjectPermission):
    """
    Permission for the nested project pipelines route (/projects/{pk}/pipelines/).

    Extends ObjectPermission to handle list/create actions where no object exists yet.
    Creates a temporary ProjectPipelineConfig instance to leverage BaseModel.check_permission(),
    which handles draft project visibility and guardian permission checks automatically.

    Follows the same pattern as UserMembershipPermission.
    """

    def has_permission(self, request, view):
        from ami.ml.models.project_pipeline_config import ProjectPipelineConfig

        if view.action in ("list", "create"):
            project = view.get_active_project()
            if not project:
                return False

            config = ProjectPipelineConfig(project=project)
            action = "retrieve" if view.action == "list" else "create"
            return config.check_permission(request.user, action)

        return super().has_permission(request, view)


class UserMembershipPermission(ObjectPermission):
    """
    Custom permission for UserProjectMembershipViewSet.

    The `list` action has no object to check against, so we treat it like a
    `retrieve` action: we fetch the active project, create a temporary
    membership object for it, and apply the same permission check. All other
    actions fall back to the default ObjectPermission logic.
    """

    def has_permission(self, request, view):
        # Special handling for the list action: treat it like retrieve action
        from ami.main.models import UserProjectMembership

        if view.action == "list":
            project = view.get_active_project()
            if not project:
                return False

            # Create an unsaved membership instance with only project set
            membership = UserProjectMembership(user=None, project=project)

            # Check whether the requesting user would be allowed to retrieve this
            return membership.check_permission(request.user, "retrieve")

        # Fallback to default ObjectPermission behavior
        return super().has_permission(request, view)
