from datetime import timedelta

from django.contrib.auth import logout
from django.utils import timezone


class SessionActivityMiddleware:
    """Met à jour la dernière activité de la session suivie (au plus toutes les 30 s)
    et ferme immédiatement la session si le compte a été désactivé."""

    INTERVALLE_MIN = timedelta(seconds=30)

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        session_key = getattr(getattr(request, "session", None), "session_key", None)
        if user is not None and user.is_authenticated:
            if not user.is_active:
                logout(request)
            elif session_key:
                from apps.comptes.models import SessionUtilisateur

                now = timezone.now()
                cutoff = now - self.INTERVALLE_MIN
                SessionUtilisateur.objects.filter(
                    session_id=session_key,
                    utilisateur=user,
                    derniere_activite__lt=cutoff,
                ).update(derniere_activite=now)
        return self.get_response(request)
