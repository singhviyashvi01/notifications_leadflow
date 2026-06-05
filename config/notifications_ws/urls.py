"""
HTTP URL patterns for the notifications_ws app.
Minimal — the real transport is WebSocket (see routing.py).
This file exists so the main urls.py include() resolves cleanly.
"""
from django.urls import path
from . import views

urlpatterns = [
    path('status/', views.ws_status, name='ws-notifications-status'),
]
