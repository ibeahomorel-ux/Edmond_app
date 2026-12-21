from .base import *

if SECRET_KEY in {"", "dev-only-change-me", "CHANGER-MOI"} or SIMPLE_JWT["SIGNING_KEY"] in {"", "dev-jwt-key-change-me", "CHANGER-MOI-CLE-DIFFERENTE-DE-SECRET_KEY"}:
    raise RuntimeError("Les clés de production doivent être définies dans l'environnement.")
if SECRET_KEY == SIMPLE_JWT["SIGNING_KEY"]:
    raise RuntimeError("JWT_SIGNING_KEY doit être distincte de SECRET_KEY.")
if len(SIMPLE_JWT["SIGNING_KEY"]) < 64 or not ALLOWED_HOSTS or not CORS_ALLOWED_ORIGINS or not CSRF_TRUSTED_ORIGINS:
    raise RuntimeError("La configuration de production est incomplète ou insuffisamment robuste.")
DEBUG = False
SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_HSTS_SECONDS = 31_536_000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
