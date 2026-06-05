from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ws_status(request):
    """
    GET /api/ws-notifications/status/
    Returns the WebSocket endpoint URL so the frontend can discover it dynamically.
    """
    return Response({
        "ws_endpoint": "ws://localhost:8000/ws/notifications/",
        "description": "Connect with ?token=<access_token> or via access_token cookie",
    })
