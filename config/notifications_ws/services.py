from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone


def push_notification_to_user(notification):
    """
    Push a newly-created Notification object to the recipient's WebSocket group.
    Safe to call from any sync Django view or signal.

    Usage:
        from notifications_ws.services import push_notification_to_user
        push_notification_to_user(notification_instance)
    """
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return  # No channel layer configured — silently skip

    group_name = f"notifications_user_{notification.receiver_id}"
    created_at = (
        notification.created_at.isoformat()
        if hasattr(notification.created_at, 'isoformat')
        else str(timezone.now().isoformat())
    )

    try:
        async_to_sync(channel_layer.group_send)(
            group_name,
            {
                "type": "send_notification",   # maps to consumer.send_notification()
                "id": notification.id,
                "message": notification.message,
                "notification_type": notification.type,
                "created_at": created_at,
            },
        )
    except Exception:
        # Never let WebSocket push crash the main request
        pass


def push_unread_count(user_id, count):
    """
    Push an updated unread count to a user's WebSocket group.
    Useful after bulk mark-as-read operations.
    """
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    group_name = f"notifications_user_{user_id}"
    try:
        async_to_sync(channel_layer.group_send)(
            group_name,
            {
                "type": "unread_count_update",
                "unread_count": count,
            },
        )
    except Exception:
        pass
