from django.contrib import admin
from .models import Espace


@admin.register(Espace)
class EspaceAdmin(admin.ModelAdmin):
    list_display = ("nom", "slug", "type", "ordre", "actif")
    list_filter = ("type", "actif")
    search_fields = ("nom", "slug", "titre", "description")
    ordering = ("ordre", "nom")
    prepopulated_fields = {"slug": ("nom",)}
    fields = ("nom", "nom_court", "slug", "titre", "description", "icone", "type", "ordre", "actif")
