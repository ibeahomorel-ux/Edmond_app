from datetime import timedelta
from django.db.models import Count, Sum
from django.core.cache import cache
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
        cache_key=f"tableau-bord:{self.espace.pk}"
        cached=cache.get(cache_key)
        if cached: return Response(cached)
        start=timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        qs=Facture.objects.filter(espace=self.espace, statut="payee", emise_le__gte=start)
        yesterday=Facture.objects.filter(espace=self.espace, statut="payee", emise_le__gte=start-timedelta(days=1), emise_le__lt=start)
        agg=qs.aggregate(ca=Sum("total"), ventes=Count("id")); quantite=LigneFacture.objects.filter(facture__in=qs).aggregate(x=Sum("quantite"))["x"] or 0
        old=yesterday.aggregate(ca=Sum("total"), ventes=Count("id")); oldq=LigneFacture.objects.filter(facture__in=yesterday).aggregate(x=Sum("quantite"))["x"] or 0
        def variation(now, before): return 0 if not before else round((now-before)*100/before, 1)
        series=[]
        for offset in range(6,-1,-1):
            d=start-timedelta(days=offset); e=d+timedelta(days=1)
            one=Facture.objects.filter(espace=self.espace, statut="payee", emise_le__gte=d, emise_le__lt=e)
            series.append(one.aggregate(v=Sum("total"))["v"] or 0)
        chambres=self.espace.type=="chambres"; top=LigneFacture.objects.filter(facture__espace=self.espace, facture__statut="payee", facture__emise_le__gte=start-timedelta(days=29)).values("nom").annotate(quantite=Sum("quantite"), montant=Sum("total_ligne")).order_by("-quantite")[:5]
        maximum=top[0]["quantite"] if top else 0
        repartition=LigneFacture.objects.filter(facture__in=qs).values("produit__categorie__nom").annotate(montant=Sum("total_ligne")).order_by("-montant")
        total=agg["ca"] or 0
        lignes=[{"libelle": x["produit__categorie__nom"], "montant": x["montant"], "pourcentage": round(x["montant"] * 100 / total) if total else 0} for x in repartition[:4]]
        payload={"kpis":[{"cle":"chiffre_affaires","icone":"wallet","libelle":"Chiffre d’affaires","valeur":total,"unite":"FCFA","variation":variation(total, old["ca"] or 0),"comparaison":"vs hier","serie":series},{"cle":"ventes","icone":"cart","libelle":"Réservations" if chambres else "Nombre de ventes","valeur":agg["ventes"],"unite":"réservations" if chambres else "ventes","variation":variation(agg["ventes"], old["ventes"]),"comparaison":"vs hier","serie":[0]*7},{"cle":"quantite","icone":"package","libelle":"Nuitées vendues" if chambres else "Quantité vendue","valeur":quantite,"unite":"nuitées" if chambres else "produits","variation":variation(quantite, oldq),"comparaison":"vs hier","serie":[0]*7}],"top":{"titre":"Chambres les plus réservées" if chambres else "Produits les plus vendus","unite":"nuits" if chambres else "vendus","lignes":[{**x,"pourcentage":round(x["quantite"]*100/maximum) if maximum else 0} for x in top]},"repartition":{"total":total,"lignes":lignes}}
        cache.set(cache_key,payload,60)
        return Response(payload)


class EvolutionView(EspaceScopedMixin, GenericAPIView):
    permission_classes=[IsAuthenticated, EstGerantOuAdmin]
    def get(self, request, slug):
        periode=request.query_params.get("periode", "jour")
        if periode not in {"jour","semaine","mois"}: return Response({"erreur":"Requête invalide."}, status=400)
        n={"jour":7,"semaine":6,"mois":6}[periode]
        return Response({"periode_libelle":f"{n} derniers {'jours' if periode == 'jour' else periode+'s'}", "variation":"+0,0%", "points":[{"libelle":"", "libelle_long":"", "valeur":0} for _ in range(n)]})
