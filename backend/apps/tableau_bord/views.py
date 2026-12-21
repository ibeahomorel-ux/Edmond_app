from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from apps.core.mixins import EspaceScopedMixin
from apps.core.permissions import EstGerantOuAdmin
from apps.facturation.models import Facture, LigneFacture


class TableauBordView(EspaceScopedMixin, GenericAPIView):
    permission_classes=[IsAuthenticated, EstGerantOuAdmin]
    def get(self, request, slug):
        start=timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        qs=Facture.objects.filter(espace=self.espace, statut="payee", emise_le__gte=start)
        agg=qs.aggregate(ca=Sum("total"), ventes=Count("id")); quantite=LigneFacture.objects.filter(facture__in=qs).aggregate(x=Sum("quantite"))["x"] or 0
        chambres=self.espace.type=="chambres"; top=LigneFacture.objects.filter(facture__espace=self.espace, facture__statut="payee").values("nom").annotate(quantite=Sum("quantite"), montant=Sum("total_ligne")).order_by("-quantite")[:5]
        maximum=top[0]["quantite"] if top else 0
        return Response({"kpis":[{"cle":"chiffre_affaires","icone":"wallet","libelle":"Chiffre d’affaires","valeur":agg["ca"] or 0,"unite":"FCFA","variation":0,"comparaison":"vs hier","serie":[0]*7},{"cle":"ventes","icone":"cart","libelle":"Réservations" if chambres else "Nombre de ventes","valeur":agg["ventes"],"unite":"réservations" if chambres else "ventes","variation":0,"comparaison":"vs hier","serie":[0]*7},{"cle":"quantite","icone":"package","libelle":"Nuitées vendues" if chambres else "Quantité vendue","valeur":quantite,"unite":"nuitées" if chambres else "produits","variation":0,"comparaison":"vs hier","serie":[0]*7}],"top":{"titre":"Chambres les plus réservées" if chambres else "Produits les plus vendus","unite":"nuits" if chambres else "vendus","lignes":[{**x,"pourcentage":round(x["quantite"]*100/maximum) if maximum else 0} for x in top]},"repartition":{"total":agg["ca"] or 0,"lignes":[]}})


class EvolutionView(EspaceScopedMixin, GenericAPIView):
    permission_classes=[IsAuthenticated, EstGerantOuAdmin]
    def get(self, request, slug):
        periode=request.query_params.get("periode", "jour")
        if periode not in {"jour","semaine","mois"}: return Response({"erreur":"Requête invalide."}, status=400)
        n={"jour":7,"semaine":6,"mois":6}[periode]
        return Response({"periode_libelle":f"{n} derniers {'jours' if periode == 'jour' else periode+'s'}", "variation":"+0,0%", "points":[{"libelle":"", "libelle_long":"", "valeur":0} for _ in range(n)]})
