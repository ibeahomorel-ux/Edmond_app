from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


class ErreurMetier(Exception):
    def __init__(self, message, statut=status.HTTP_400_BAD_REQUEST):
        self.message, self.statut = message, statut


def gestionnaire_erreurs(exc, contexte):
    if isinstance(exc, ErreurMetier):
        return Response({"erreur": exc.message}, status=exc.statut)
    response = exception_handler(exc, contexte)
    if response is None:
        return Response({"erreur": "Erreur du serveur. Réessayez dans un instant."}, status=500)
    data = response.data
    if isinstance(data, dict) and "detail" in data:
        message = str(data["detail"])
    else:
        message = str(next(iter(_messages(data)), "Requête invalide."))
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
