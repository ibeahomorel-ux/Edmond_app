from .base import *

DEBUG = True
SIMPLE_JWT["SIGNING_KEY"] = env("JWT_SIGNING_KEY", default="dev-jwt-key-change-me")
