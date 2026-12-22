from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import AccesEspace, SessionUtilisateur, Utilisateur


class AccesInline(admin.TabularInline):
    model = AccesEspace
    extra = 1
    fields = ("espace", "role", "peut_annuler_factures", "actif")


@admin.register(Utilisateur)
class UtilisateurAdmin(UserAdmin):
    inlines = [AccesInline]
    list_display = ("username", "nom_affiche", "is_active", "is_staff", "last_login")
    search_fields = ("username", "nom_affiche")


@admin.register(SessionUtilisateur)
class SessionUtilisateurAdmin(admin.ModelAdmin):
    list_display = ("utilisateur", "role", "espace", "debut", "derniere_activite", "adresse_ip")
    list_filter = ("role", "espace")
    readonly_fields = ("session", "utilisateur", "espace", "role", "debut", "derniere_activite", "adresse_ip")
