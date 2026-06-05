# import json
# from channels.generic.websocket import AsyncWebsocketConsumer
# from channels.db import database_sync_to_async
# from django.contrib.auth.models import AnonymousUser


# class NotificationConsumer(AsyncWebsocketConsumer):
#     """
#     WebSocket consumer for real-time notifications.
#     Each aauthenticated user gets their own group: notifications_user_{id}
#     """

#     async def connect(self):
#         user = self.scope.get('user')
#         if not user or isinstance(user, AnonymousUser) or not user.is_authenticated:
#             await self.close(code=4001)
#             return

#         self.user_id = user.id
#         self.group_name = f"notifications_user_{self.user_id}"

#         # Join user-specific group
#         await self.channel_layer.group_add(self.group_name, self.channel_name)
#         await self.accept()

#         # Send current unread count on connection
#         count = await self.get_unread_count(self.user_id)
#         await self.send(text_data=json.dumps({
#             "type": "connection_established",
#             "unread_count": count,
#         }))

#     async def disconnect(self, close_code):
#         if hasattr(self, 'group_name'):
#             await self.channel_layer.group_discard(self.group_name, self.channel_name)

#     async def receive(self, text_data):
#         """Handle messages from the frontend (e.g. ping/mark-read requests)."""
#         try:
#             data = json.loads(text_data)
#             if data.get("type") == "ping":
#                 await self.send(text_data=json.dumps({"type": "pong"}))
#         except (json.JSONDecodeError, KeyError):
#             pass

#     # ── Group message handlers ──────────────────────────────────────────────

#     async def send_notification(self, event):
#         """Receive a notification event from the channel layer and forward to WebSocket."""
#         await self.send(text_data=json.dumps({
#             "type": "notification",
#             "id": event["id"],
#             "message": event["message"],
#             "notification_type": event.get("notification_type", ""),
#             "created_at": event.get("created_at", ""),
#             "is_read": False,
#         }))

#     async def unread_count_update(self, event):
#         """Receive an unread-count update and forward to WebSocket."""
#         await self.send(text_data=json.dumps({
#             "type": "unread_count",
#             "unread_count": event["unread_count"],
#         }))

#     # ── DB helpers ──────────────────────────────────────────────────────────

#     @database_sync_to_async
#     def get_unread_count(self, user_id):
#         from leads.models import Notification
#         try:
#             return Notification.objects.filter(receiver_id=user_id, is_read=False).count()
#         except Exception:
#             return 0


import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async


class NotificationConsumer(AsyncWebsocketConsumer):
    """
    WebSocket consumer for real-time notifications.
    DEBUG VERSION: auth disabled for testing connection.
    """

    async def connect(self):
        # 🔥 DEBUG: confirm socket reaches backend
        print("🔥 WS CONNECT HIT")

        # TEMP: accept every connection (remove auth for now)
        await self.accept()

        self.user_id = None
        self.group_name = "notifications_global"

        # Join a global group (for testing)
        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name
        )

        # Send initial message
        await self.send(text_data=json.dumps({
            "type": "connection_established",
            "message": "WebSocket connected successfully 🚀"
        }))

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name
            )

        print("❌ WS DISCONNECTED", close_code)

    async def receive(self, text_data):
        """Handle messages from frontend"""
        try:
            data = json.loads(text_data)

            if data.get("type") == "ping":
                await self.send(text_data=json.dumps({
                    "type": "pong"
                }))

        except Exception as e:
            print("WS RECEIVE ERROR:", e)

    # ── Event handlers ─────────────────────────────

    async def send_notification(self, event):
        await self.send(text_data=json.dumps({
            "type": "notification",
            "message": event.get("message"),
        }))

    async def unread_count_update(self, event):
        await self.send(text_data=json.dumps({
            "type": "unread_count",
            "unread_count": event.get("unread_count", 0),
        }))