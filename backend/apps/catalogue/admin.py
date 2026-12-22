from django.contrib import admin
from .models import Categorie, Produit


@admin.register(Categorie)
class CategorieAdmin(admin.ModelAdmin):
    list_display = ("nom", "espace", "prix_nuit", "ordre")
    list_filter = ("espace",)
    search_fields = ("nom",)


@admin.register(Produit)
class ProduitAdmin(admin.ModelAdmin):
    list_display = ("nom", "espace", "categorie", "prix", "actif")
    list_filter = ("espace", "categorie", "actif")
    search_fields = ("nom",)

    def has_delete_permission(self, request, obj=None):
        if obj is None:
            return True
        from apps.facturation.models import LigneFacture

        return not LigneFacture.objects.filter(produit=obj).exists()
