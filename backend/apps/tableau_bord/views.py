from datetime import timedelta

from django.core.cache import cache
from django.db.models import Count, Sum
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.exceptions import ErreurMetier
from apps.core.mixins import EspaceScopedViewSetMixin
from apps.core.permissions import AccesEspacePermission, EstGerantOuAdmin
from apps.facturation.models import Facture, LigneFacture

JOURS_FR = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]
MOIS_FR = ["", "Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."]
MOIS_LONG_FR = ["", "Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"]


def _variation(now, before):
    return 0 if not before else round((now - before) * 100 / before, 1)


def _format_variation_pct(now, before):
    v = _variation(now, before)
    sign = "+" if v >= 0 else ""
    return f"{sign}{v:.1f}%".replace(".", ",")


class TableauBordViewSet(EspaceScopedViewSetMixin, viewsets.ViewSet):
    """Indicateurs, top produits/chambres, répartition et courbe d'évolution d'un espace."""

    permission_classes = [IsAuthenticated, AccesEspacePermission, EstGerantOuAdmin]

    @extend_schema(responses={200: {"type": "object"}})
    def list(self, request, slug=None):
        cache_key = f"tableau-bord:{self.espace.pk}"
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)

        start = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        qs = Facture.objects.filter(espace=self.espace, statut=Facture.Statut.PAYEE, emise_le__gte=start)
        yesterday = Facture.objects.filter(
            espace=self.espace,
            statut=Facture.Statut.PAYEE,
            emise_le__gte=start - timedelta(days=1),
            emise_le__lt=start,
        )
        agg = qs.aggregate(ca=Sum("total"), ventes=Count("id"))
        quantite = LigneFacture.objects.filter(facture__in=qs).aggregate(x=Sum("quantite"))["x"] or 0
        old = yesterday.aggregate(ca=Sum("total"), ventes=Count("id"))
        oldq = LigneFacture.objects.filter(facture__in=yesterday).aggregate(x=Sum("quantite"))["x"] or 0

        serie_ca, serie_ventes, serie_qte = [], [], []
        for offset in range(6, -1, -1):
            d = start - timedelta(days=offset)
            e = d + timedelta(days=1)
            jour_qs = Facture.objects.filter(
                espace=self.espace, statut=Facture.Statut.PAYEE, emise_le__gte=d, emise_le__lt=e
            )
            jour_agg = jour_qs.aggregate(ca=Sum("total"), ventes=Count("id"))
            serie_ca.append(jour_agg["ca"] or 0)
            serie_ventes.append(jour_agg["ventes"] or 0)
            serie_qte.append(
                LigneFacture.objects.filter(facture__in=jour_qs).aggregate(x=Sum("quantite"))["x"] or 0
            )

        chambres = self.espace.type == "chambres"
        top = list(
            LigneFacture.objects.filter(
                facture__espace=self.espace,
                facture__statut=Facture.Statut.PAYEE,
                facture__emise_le__gte=start - timedelta(days=29),
            )
            .values("nom")
            .annotate(quantite=Sum("quantite"), montant=Sum("total_ligne"))
            .order_by("-quantite")[:5]
        )
        maximum = top[0]["quantite"] if top else 0
        repartition = (
            LigneFacture.objects.filter(facture__in=qs)
            .values("produit__categorie__nom")
            .annotate(montant=Sum("total_ligne"))
            .order_by("-montant")
        )
        total = agg["ca"] or 0
        lignes = [
            {
                "libelle": x["produit__categorie__nom"],
                "montant": x["montant"],
                "pourcentage": round(x["montant"] * 100 / total) if total else 0,
            }
            for x in repartition[:4]
        ]

        payload = {
            "kpis": [
                {
                    "cle": "chiffre_affaires",
                    "icone": "wallet",
                    "libelle": "Chiffre d’affaires",
                    "valeur": total,
                    "unite": "FCFA",
                    "variation": _variation(total, old["ca"] or 0),
                    "comparaison": "vs hier",
                    "serie": serie_ca,
                },
                {
                    "cle": "ventes",
                    "icone": "cart",
                    "libelle": "Réservations" if chambres else "Nombre de ventes",
                    "valeur": agg["ventes"],
                    "unite": "réservations" if chambres else "ventes",
                    "variation": _variation(agg["ventes"], old["ventes"]),
                    "comparaison": "vs hier",
                    "serie": serie_ventes,
                },
                {
                    "cle": "quantite",
                    "icone": "package",
                    "libelle": "Nuitées vendues" if chambres else "Quantité vendue",
                    "valeur": quantite,
                    "unite": "nuitées" if chambres else "produits",
                    "variation": _variation(quantite, oldq),
                    "comparaison": "vs hier",
                    "serie": serie_qte,
                },
            ],
            "top": {
                "titre": "Chambres les plus réservées" if chambres else "Produits les plus vendus",
                "unite": "nuits" if chambres else "vendus",
                "lignes": [
                    {**x, "pourcentage": round(x["quantite"] * 100 / maximum) if maximum else 0}
                    for x in top
                ],
            },
            "repartition": {"total": total, "lignes": lignes},
        }
        cache.set(cache_key, payload, 60)
        return Response(payload)

    @extend_schema(responses={200: {"type": "object"}})
    @action(detail=False, methods=["get"], url_path="evolution")
    def evolution(self, request, slug=None):
        periode = request.query_params.get("periode", "jour")
        if periode not in {"jour", "semaine", "mois"}:
            raise ErreurMetier("Période invalide (jour, semaine ou mois).")

        today = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        base_qs = Facture.objects.filter(espace=self.espace, statut=Facture.Statut.PAYEE)
        points = []

        if periode == "jour":
            n = 7
            for offset in range(n - 1, -1, -1):
                d = today - timedelta(days=offset)
                e = d + timedelta(days=1)
                val = base_qs.filter(emise_le__gte=d, emise_le__lt=e).aggregate(v=Sum("total"))["v"] or 0
                points.append(
                    {
                        "libelle": JOURS_FR[d.weekday()],
                        "libelle_long": f"{JOURS_FR[d.weekday()]}. {d.day} {MOIS_FR[d.month].lower()}",
                        "valeur": val,
                    }
                )
            start_lbl = today - timedelta(days=n - 1)
            periode_libelle = f"7 derniers jours ({start_lbl.day} – {today.day} {MOIS_FR[today.month].lower()})"
            prev_val = base_qs.filter(
                emise_le__gte=today - timedelta(days=2 * n - 1),
                emise_le__lt=today - timedelta(days=n - 1),
            ).aggregate(v=Sum("total"))["v"] or 0

        elif periode == "semaine":
            n = 6
            monday = today - timedelta(days=today.weekday())
            for offset in range(n - 1, -1, -1):
                w_start = monday - timedelta(weeks=offset)
                w_end = w_start + timedelta(weeks=1)
                week_no = w_start.isocalendar().week
                val = base_qs.filter(emise_le__gte=w_start, emise_le__lt=w_end).aggregate(v=Sum("total"))["v"] or 0
                points.append({"libelle": f"S{week_no}", "libelle_long": f"Semaine {week_no}", "valeur": val})
            periode_libelle = "6 dernières semaines"
            prev_val = base_qs.filter(
                emise_le__gte=monday - timedelta(weeks=2 * n - 1),
                emise_le__lt=monday - timedelta(weeks=n - 1),
            ).aggregate(v=Sum("total"))["v"] or 0

        else:
            n = 6
            cur_month = today.replace(day=1)
            months = []
            y, m = cur_month.year, cur_month.month
            for _ in range(n):
                months.append((y, m))
                m -= 1
                if m == 0:
                    m = 12
                    y -= 1
            months.reverse()
            for idx, (yy, mm) in enumerate(months):
                m_start = cur_month.replace(year=yy, month=mm, day=1)
                ny, nm = (yy + 1, 1) if mm == 12 else (yy, mm + 1)
                m_end = cur_month.replace(year=ny, month=nm, day=1)
                val = base_qs.filter(emise_le__gte=m_start, emise_le__lt=m_end).aggregate(v=Sum("total"))["v"] or 0
                suffix = " (en cours)" if idx == n - 1 else ""
                points.append(
                    {
                        "libelle": MOIS_FR[mm],
                        "libelle_long": f"{MOIS_LONG_FR[mm]}{suffix}",
                        "valeur": val,
                    }
                )
            periode_libelle = "6 derniers mois"
            prev_months_y, prev_months_m = months[0]
            py, pm = prev_months_y, prev_months_m
            for _ in range(n):
                pm -= 1
                if pm == 0:
                    pm = 12
                    py -= 1
            prev_start = cur_month.replace(year=py, month=pm, day=1)
            prev_end = cur_month.replace(year=prev_months_y, month=prev_months_m, day=1)
            prev_val = base_qs.filter(emise_le__gte=prev_start, emise_le__lt=prev_end).aggregate(v=Sum("total"))["v"] or 0

        total_actuel = sum(p["valeur"] for p in points)
        return Response(
            {
                "periode_libelle": periode_libelle,
                "variation": _format_variation_pct(total_actuel, prev_val),
                "points": points,
            }
        )
