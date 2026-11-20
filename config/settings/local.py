from typing import TYPE_CHECKING

from .base import *  # noqa
from .base import env

if TYPE_CHECKING:
    from django.http import HttpRequest  # noqa: F401 # Check wemake template about why this is needed

# GENERAL
# ------------------------------------------------------------------------------
# https://docs.djangoproject.com/en/dev/ref/settings/#debug
DEBUG = True
# https://docs.djangoproject.com/en/dev/ref/settings/#secret-key
SECRET_KEY = env(
    "DJANGO_SECRET_KEY",
    default="3T3ckueKQBdtUaY9IcQdpkEK25HnAHYDFAh2FaK4bIjP6ybVfej9fGo2EHeLDaVa",
)
# https://docs.djangoproject.com/en/dev/ref/settings/#allowed-hosts
ALLOWED_HOSTS = [
    "localhost",
    "0.0.0.0",
    "127.0.0.1",
    "django",
] + env.list("DJANGO_ALLOWED_HOSTS", default=[])

# WhiteNoise
# ------------------------------------------------------------------------------
# http://whitenoise.evans.io/en/latest/django.html#using-whitenoise-in-development
INSTALLED_APPS = ["whitenoise.runserver_nostatic"] + INSTALLED_APPS  # noqa: F405

# Long queries can be a problem in development, this should stop them after 30s
database_options = DATABASES["default"].get("OPTIONS", {})  # noqa: F405
database_options["options"] = "-c statement_timeout=30s"
DATABASES["default"]["OPTIONS"] = database_options  # noqa: F405

# django-debug-toolbar
# ------------------------------------------------------------------------------
# https://django-debug-toolbar.readthedocs.io/en/latest/installation.html#prerequisites
INSTALLED_APPS += ["debug_toolbar"]  # noqa: F405
# https://django-debug-toolbar.readthedocs.io/en/latest/installation.html#middleware
MIDDLEWARE += [  # noqa: F405
    "debug_toolbar.middleware.DebugToolbarMiddleware",
    "ami.contrib.middleware.NonHtmlDebugToolbarMiddleware",
]

# https://django-debug-toolbar.readthedocs.io/en/latest/configuration.html#debug-toolbar-config
DEBUG_TOOLBAR_CONFIG = {
    # The SQL panel is off: its parser raises an error on a very long query (for example an occurrence list
    # that holds occurrences with hundreds of detections), and the request then fails with a 500.
    "DISABLE_PANELS": ["debug_toolbar.panels.redirects.RedirectsPanel", "debug_toolbar.panels.sql.SQLPanel"],
    "SHOW_TEMPLATE_CONTEXT": True,
}
# https://django-debug-toolbar.readthedocs.io/en/latest/installation.html#internal-ips
INTERNAL_IPS = ["127.0.0.1", "10.0.2.2", "*"]
if env("USE_DOCKER") == "yes":
    import socket

    hostname, _, ips = socket.gethostbyname_ex(socket.gethostname())
    INTERNAL_IPS += [".".join(ip.split(".")[:-1] + ["1"]) for ip in ips]

# django-extensions
# ------------------------------------------------------------------------------
# https://django-extensions.readthedocs.io/en/latest/installation_instructions.html#configuration
INSTALLED_APPS += ["django_extensions"]  # noqa: F405
# Celery
# ------------------------------------------------------------------------------

# https://docs.celeryq.dev/en/stable/userguide/configuration.html#task-eager-propagates
CELERY_TASK_EAGER_PROPAGATES = True
# Your stuff...
# ------------------------------------------------------------------------------
