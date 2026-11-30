"""Record Mailjet delivery events (via django-anymail's webhook) on NotificationLog.

Events only update the notification's provider_* fields; they never change a
booking. Processing is idempotent: a repeated or older event is ignored.
"""
import logging
import uuid

from anymail.signals import tracking
from django.dispatch import receiver
from django.utils import timezone

from .models import NotificationLog

logger = logging.getLogger(__name__)


def _find_log(event):
    notification_id = (event.metadata or {}).get("notification_id")
    if notification_id:
        try:
            return NotificationLog.objects.filter(pk=uuid.UUID(str(notification_id))).first()
        except ValueError:
            return None
    if event.message_id:
        return NotificationLog.objects.filter(provider_message_id=str(event.message_id)).first()
    return None


@receiver(tracking, dispatch_uid="notifications.record_provider_event")
def record_provider_event(sender, event, esp_name, **kwargs):
    log = _find_log(event)
    if log is None:
        logger.info("%s %s event for an unknown message ignored", esp_name, event.event_type)
        return
    when = event.timestamp or timezone.now()
    if log.provider_event_at and when < log.provider_event_at:
        return  # an older event arriving late must not overwrite a newer one
    NotificationLog.objects.filter(pk=log.pk).update(provider_event=(event.event_type or "")[:20],
                                                     provider_event_at=when)
