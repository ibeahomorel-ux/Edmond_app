import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import JsonResponse
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, NotAuthenticated, ValidationError as DRFValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def csrf_failure_json(request, reason=""):
    """Renvoie une erreur JSON cohérente lors d'un échec CSRF (plutôt qu'une page HTML)."""
    return JsonResponse(
        {"erreur": "Jeton de sécurité CSRF manquant ou invalide. Rechargez la page."},
        status=status.HTTP_403_FORBIDDEN,
    )


def axes_lockout_json(request, credentials=None, *args, **kwargs):
    """Renvoie une erreur 429 JSON lors du verrouillage anti brute-force django-axes."""
    return JsonResponse(
        {"erreur": "Trop de tentatives de connexion. Réessayez dans 15 minutes."},
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )


class ErreurMetier(Exception):
    def __init__(self, message, statut=status.HTTP_400_BAD_REQUEST):
        self.message, self.statut = message, statut


def gestionnaire_erreurs(exc, contexte):
    if isinstance(exc, ErreurMetier):
        return Response({"erreur": exc.message}, status=exc.statut)
    if isinstance(exc, DjangoValidationError):
        message = str(next(iter(_messages(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)), "Requête invalide."))
        return Response({"erreur": message}, status=status.HTTP_400_BAD_REQUEST)
    response = exception_handler(exc, contexte)
    if response is None:
        logger.exception("Erreur non gérée dans l'API Espace Pro", exc_info=exc)
        return Response(
            {"erreur": "Erreur du serveur. Réessayez dans un instant."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
    data = response.data
    if isinstance(data, dict) and "detail" in data:
        message = str(data["detail"])
    else:
        message = str(next(iter(_messages(data)), "Requête invalide."))
    if isinstance(exc, (NotAuthenticated, AuthenticationFailed)):
        return Response(
            {"erreur": "Session expirée. Reconnectez-vous."},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    if response.status_code == status.HTTP_403_FORBIDDEN and "CSRF" in message.upper():
        message = "Jeton de sécurité CSRF manquant ou invalide. Rechargez la page."
    return Response({"erreur": message}, status=response.status_code)


def _messages(value):
    if isinstance(value, dict):
        for item in value.values():
            yield from _messages(item)
    elif isinstance(value, (list, tuple)):
        for item in value:
            yield from _messages(item)
    else:
        yield value
