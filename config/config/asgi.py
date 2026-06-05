"""
ASGI config for config project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/6.0/howto/deployment/asgi/
"""

import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

from django.core.asgi import get_asgi_application

# Must call get_asgi_application() FIRST to populate the app registry
# before importing anything that touches Django models or auth.
django_asgi_app = get_asgi_application()

# ── These imports MUST come after get_asgi_application() ────────────────────
from channels.routing import ProtocolTypeRouter, URLRouter  # noqa: E402
from config.jwt_auth import JWTAuthMiddleware               # noqa: E402
import notifications_ws.routing                             # noqa: E402

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": JWTAuthMiddleware(
        URLRouter(
            notifications_ws.routing.websocket_urlpatterns
        )
    ),
})

