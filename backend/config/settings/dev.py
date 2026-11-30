from .base import *  # noqa: F401,F403
from .base import MAILJET_BACKEND, MJ_APIKEY_PUBLIC, STORAGES, env

DEBUG = env.bool("DJANGO_DEBUG", default=True)
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "0.0.0.0"])
# With Mailjet keys in .env, local development sends through Mailjet like production;
# otherwise emails are printed to the console (or EMAIL_BACKEND if set).
EMAIL_BACKEND = (MAILJET_BACKEND if MJ_APIKEY_PUBLIC
                 else env("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend"))
STORAGES["staticfiles"] = {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}
