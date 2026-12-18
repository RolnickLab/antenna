import logging
from contextlib import contextmanager
from contextvars import ContextVar

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.db import transaction
from django.db.models.signals import m2m_changed, post_delete, post_save
from django.dispatch import receiver
from guardian.models import GroupObjectPermission, UserObjectPermission

from ami.base.permissions import mark_permissions_changed
from ami.main.models import Project, UserProjectMembership
from ami.users.roles import Role, create_roles_for_project

logger = logging.getLogger(__name__)

# Thread-safe flag to suppress the manage_project_membership signal handler.
# When True, the handler returns early without creating/deleting memberships.
#
# Why not just disconnect/reconnect the signal?
# Django signals are global (process-wide). Disconnecting in a request handler
# suppresses the signal for ALL concurrent requests in the same process, not
# just the current one. Under concurrent load (gunicorn threads, async workers),
# another request's group changes would silently skip the handler, leaving
# users in permission groups without corresponding UserProjectMembership records.
# ContextVar is scoped to the current thread/coroutine, so suppression only
# affects the caller that requested it.
_skip_membership_signal: ContextVar[bool] = ContextVar("_skip_membership_signal", default=False)


@contextmanager
def suppress_membership_signal():
    """Suppress manage_project_membership for the current thread/coroutine.

    Use this when managing memberships and roles directly (e.g., in API views)
    so the signal doesn't interfere by creating/deleting memberships in response
    to the group changes you're making intentionally.
    """
    token = _skip_membership_signal.set(True)
    try:
        yield
    finally:
        _skip_membership_signal.reset(token)


def create_roles(sender, **kwargs):
    """Creates predefined roles with specific permissions ."""

    logger.info("Creating roles for all projects")
    try:
        for project in Project.objects.all():
            try:
                create_roles_for_project(project)
            except Exception as e:
                logger.warning(f"Failed to create roles for project {project.pk} ({project.name}): {e}")
                continue
    except Exception as e:
        logger.warning(
            f"Failed to create roles during migration: {e}. This can be run manually via management command."
        )


@receiver(m2m_changed, sender=Group.user_set.through)
def manage_project_membership(sender, instance, action, reverse, model, pk_set, **kwargs):
    """
    When a user is added/removed from a permissions group, update project members accordingly.
    """
    if action not in ["post_add", "post_remove"]:
        return

    # This handler expects instance=User, pk_set=Group PKs, which is the case
    # when reverse=False (called via user.groups.add/remove()). All callers go through
    # Role.assign_user and Role.unassign_user. When reverse=True (group.user_set.add/remove()),
    # instance is a Group and pk_set contains User PKs, which would break lookups below.
    if reverse:
        return

    if _skip_membership_signal.get():
        logger.debug("Skipping manage_project_membership (suppressed by caller).")
        return

    # Suppress re-entrancy: Role.assign_user (called elsewhere, e.g. from
    # set_project_members_permissions in main/signals.py) modifies Group.user_set,
    # which would fire this handler again. The suppression is scoped to this
    # thread only via ContextVar — other concurrent requests are unaffected.
    with suppress_membership_signal():
        with transaction.atomic():
            for group in Group.objects.filter(pk__in=pk_set):
                # @TODO : Refactor after adding the project <-> Group formal relationship
                parts = group.name.split("_")  # Expected format: {project_id}_{project_name}_{Role}

                try:
                    project_id = int(parts[0])
                    project = Project.objects.get(id=project_id)
                except (ValueError, Project.DoesNotExist):
                    logger.warning(f"Skipping invalid group or missing project: {group.name}")
                    continue

                user = instance
                if action == "post_add":
                    _, created = UserProjectMembership.objects.get_or_create(project=project, user=user)
                    if created:
                        logger.info(f"Added {user.email} to project {project.name} members.")
                    else:
                        logger.info(f"User {user.email} already a member of project {project.name}.")

                elif action == "post_remove":
                    has_any_role = Role.user_has_any_role(user, project)
                    if not has_any_role:
                        UserProjectMembership.objects.filter(project=project, user=user).delete()
                        logger.info(f"Removed {user.email} from project {project.name} members")


@receiver(m2m_changed, sender=Group.user_set.through)
@receiver(m2m_changed, sender=Group.permissions.through)
@receiver(m2m_changed, sender=get_user_model().user_permissions.through)
@receiver(post_save, sender=GroupObjectPermission)
@receiver(post_delete, sender=GroupObjectPermission)
@receiver(post_save, sender=UserObjectPermission)
@receiver(post_delete, sender=UserObjectPermission)
@receiver(post_save, sender=get_user_model())
def drop_cached_permissions(sender, **kwargs):
    """Make requests look up permissions again after a role, permission or user flag changes."""
    if kwargs.get("action", "post_").startswith("post_"):
        mark_permissions_changed()
