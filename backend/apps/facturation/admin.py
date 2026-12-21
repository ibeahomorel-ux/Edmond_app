from django.contrib import admin
from .models import Facture, LigneFacture
class LigneInline(admin.TabularInline): model=LigneFacture; extra=0; readonly_fields=("produit","nom","prix_unitaire","quantite","total_ligne")
@admin.register(Facture)
class FactureAdmin(admin.ModelAdmin):
    list_display=("numero","espace","total","statut","emise_le"); list_filter=("espace","statut"); search_fields=("numero",); inlines=[LigneInline]
    def has_add_permission(self, request): return False
    def has_change_permission(self, request, obj=None): return False
    def has_delete_permission(self, request, obj=None): return False
