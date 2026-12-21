from .base import *

DEBUG = True
SIMPLE_JWT["SIGNING_KEY"] = env("JWT_SIGNING_KEY", default="dev-jwt-key-change-me-please-replace-this-with-a-long-development-key-000")
