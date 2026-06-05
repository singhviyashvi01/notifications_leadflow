from django.apps import AppConfig


class NotificationsWsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'notifications_ws'
    verbose_name = 'Notifications WebSocket'

    def ready(self):
        """
        Connect the post_save signal for the Notification model.
        This fires push_notification_to_user for every newly-created
        Notification, without touching any existing app code.
        """
        from django.db.models.signals import post_save
        from django.dispatch import receiver

        try:
            from leads.models import Notification
            from notifications_ws.services import push_notification_to_user

            @receiver(post_save, sender=Notification, dispatch_uid='ws_push_notification')
            def on_notification_created(sender, instance, created, **kwargs):
                if created:
                    push_notification_to_user(instance)

        except Exception:
            # Never crash on startup if something isn't ready yet
            pass
