from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import AccesEspace, Utilisateur
class AccesInline(admin.TabularInline): model=AccesEspace; extra=1
@admin.register(Utilisateur)
class UtilisateurAdmin(UserAdmin): inlines=[AccesInline]; list_display=("username","nom_affiche","is_active","is_staff")
