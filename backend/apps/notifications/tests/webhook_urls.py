"""Test URLconf: the normal routes plus the Mailjet event webhook.

config/urls.py routes the webhook only when MAILJET_WEBHOOK_SECRET and Mailjet
keys are set at start-up, which the test environment doesn't do.
"""
from django.urls import include, path

from config.urls import urlpatterns as base_urlpatterns

urlpatterns = [*base_urlpatterns, path("anymail/", include("anymail.urls"))]
