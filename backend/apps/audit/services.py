from .models import JournalAudit


def journaliser(action, acteur=None, espace=None, objet=None, details=None, request=None, identifiant_saisi=""):
    safe = {k: v for k, v in (details or {}).items() if k.lower() not in {"password", "mot_de_passe", "token", "access", "refresh", "telephone"}}
    return JournalAudit.objects.create(action=action, acteur=acteur if getattr(acteur, "pk", None) else None, espace=espace, identifiant_saisi=identifiant_saisi[:150], objet_type=type(objet).__name__ if objet else "", objet_id=str(objet.pk) if objet else "", details=safe, adresse_ip=request.META.get("REMOTE_ADDR") if request else None)
