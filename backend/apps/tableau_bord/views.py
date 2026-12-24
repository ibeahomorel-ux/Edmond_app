from datetime import date, datetime, time, timedelta

from django.core.cache import cache
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate, TruncHour
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.catalogue.models import Produit
from apps.core.exceptions import ErreurMetier
from apps.core.mixins import EspaceScopedViewSetMixin
from apps.core.permissions import AccesEspacePermission, EstDirecteurOuAdmin
from apps.espaces.models import Espace
from apps.facturation.models import Facture, LigneFacture

JOURS_FR = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]
JOURS_LONG_FR = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
MOIS_FR = ["", "Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."]
MOIS_COURT_FR = ["", "janv", "fév", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"]
MOIS_LONG_FR = ["", "Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"]
HEURES_DIRECTION = [8, 10, 12, 14, 16, 18, 20, 22]


def _short_fr(d):
    return f"{d.day} {MOIS_COURT_FR[d.month]}"


def _long_fr(d):
    return f"{d.day} {MOIS_COURT_FR[d.month]} {d.year}"


def _full_day_fr(d):
    return f"{JOURS_LONG_FR[d.weekday()]} {d.day} {MOIS_LONG_FR[d.month].lower()}"


def _variation(now, before):
    return 0 if not before else round((now - before) * 100 / before, 1)


def _format_variation_pct(now, before):
    v = _variation(now, before)
    sign = "+" if v >= 0 else ""
    return f"{sign}{v:.1f}%".replace(".", ",")


def _construire_evolution(base_qs, periode):
    if periode not in {"jour", "semaine", "mois"}:
        raise ErreurMetier("Période invalide (jour, semaine ou mois).")

    today = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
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
    return {
        "periode_libelle": periode_libelle,
        "variation": _format_variation_pct(total_actuel, prev_val),
        "points": points,
    }


def _construire_kpis_et_series(base_qs, start, chambres=False, global_view=False):
    qs = base_qs.filter(emise_le__gte=start)
    yesterday = base_qs.filter(emise_le__gte=start - timedelta(days=1), emise_le__lt=start)
    agg = qs.aggregate(ca=Sum("total"), ventes=Count("id"))
    quantite = LigneFacture.objects.filter(facture__in=qs).aggregate(x=Sum("quantite"))["x"] or 0
    old = yesterday.aggregate(ca=Sum("total"), ventes=Count("id"))
    oldq = LigneFacture.objects.filter(facture__in=yesterday).aggregate(x=Sum("quantite"))["x"] or 0

    serie_ca, serie_ventes, serie_qte = [], [], []
    for offset in range(6, -1, -1):
        d = start - timedelta(days=offset)
        e = d + timedelta(days=1)
        jour_qs = base_qs.filter(emise_le__gte=d, emise_le__lt=e)
        jour_agg = jour_qs.aggregate(ca=Sum("total"), ventes=Count("id"))
        serie_ca.append(jour_agg["ca"] or 0)
        serie_ventes.append(jour_agg["ventes"] or 0)
        serie_qte.append(
            LigneFacture.objects.filter(facture__in=jour_qs).aggregate(x=Sum("quantite"))["x"] or 0
        )

    total = agg["ca"] or 0
    if global_view:
        label_ventes, unite_ventes = "Ventes totales", "ventes"
        label_qte, unite_qte = "Unités & nuitées", "unités"
    elif chambres:
        label_ventes, unite_ventes = "Réservations", "réservations"
        label_qte, unite_qte = "Nuitées vendues", "nuitées"
    else:
        label_ventes, unite_ventes = "Nombre de ventes", "ventes"
        label_qte, unite_qte = "Quantité vendue", "produits"

    kpis = [
        {
            "cle": "chiffre_affaires",
            "icone": "wallet",
            "libelle": "Chiffre d’affaires global" if global_view else "Chiffre d’affaires",
            "valeur": total,
            "unite": "FCFA",
            "variation": _variation(total, old["ca"] or 0),
            "comparaison": "vs hier",
            "serie": serie_ca,
        },
        {
            "cle": "ventes",
            "icone": "cart",
            "libelle": label_ventes,
            "valeur": agg["ventes"],
            "unite": unite_ventes,
            "variation": _variation(agg["ventes"], old["ventes"]),
            "comparaison": "vs hier",
            "serie": serie_ventes,
        },
        {
            "cle": "quantite",
            "icone": "package",
            "libelle": label_qte,
            "valeur": quantite,
            "unite": unite_qte,
            "variation": _variation(quantite, oldq),
            "comparaison": "vs hier",
            "serie": serie_qte,
        },
    ]
    return qs, total, kpis


class TableauBordViewSet(EspaceScopedViewSetMixin, viewsets.ViewSet):
    """Tableau de bord propre à un espace (accessible à tout utilisateur actif rattaché à cet espace)."""

    permission_classes = [IsAuthenticated, AccesEspacePermission]

    @extend_schema(responses={200: {"type": "object"}})
    def list(self, request, slug=None):
        cache_key = f"tableau-bord:{self.espace.pk}"
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)

        start = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        base_qs = Facture.objects.filter(espace=self.espace, statut=Facture.Statut.PAYEE)
        chambres = self.espace.type == "chambres"
        qs, total, kpis = _construire_kpis_et_series(base_qs, start, chambres=chambres)

        top = list(
            LigneFacture.objects.filter(
                facture__in=base_qs.filter(emise_le__gte=start - timedelta(days=29))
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
        lignes = [
            {
                "libelle": x["produit__categorie__nom"],
                "montant": x["montant"],
                "pourcentage": round(x["montant"] * 100 / total) if total else 0,
            }
            for x in repartition[:4]
        ]

        payload = {
            "kpis": kpis,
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
        base_qs = Facture.objects.filter(espace=self.espace, statut=Facture.Statut.PAYEE)
        return Response(_construire_evolution(base_qs, periode))


class TableauBordGlobalViewSet(viewsets.ViewSet):
    """Tableau de bord général consolidant tous les espaces (exclusivement directeur et administrateur)."""

    permission_classes = [IsAuthenticated, EstDirecteurOuAdmin]

    @extend_schema(responses={200: {"type": "object"}})
    def list(self, request):
        cache_key = "tableau-bord:global"
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)

        start = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        base_qs = Facture.objects.filter(
            espace__actif=True,
            espace__type__in=[Espace.Type.CHAMBRES, Espace.Type.PRODUITS],
            statut=Facture.Statut.PAYEE,
        )
        qs, total, kpis = _construire_kpis_et_series(base_qs, start, global_view=True)

        top = list(
            LigneFacture.objects.filter(
                facture__in=base_qs.filter(emise_le__gte=start - timedelta(days=29))
            )
            .values("nom")
            .annotate(quantite=Sum("quantite"), montant=Sum("total_ligne"))
            .order_by("-montant")[:5]
        )
        maximum = top[0]["montant"] if top else 0

        # Répartition du chiffre d'affaires du jour par espace
        repartition_qs = (
            qs.values("espace__nom")
            .annotate(montant=Sum("total"))
            .order_by("-montant")
        )
        lignes = [
            {
                "libelle": x["espace__nom"],
                "montant": x["montant"] or 0,
                "pourcentage": round((x["montant"] or 0) * 100 / total) if total else 0,
            }
            for x in repartition_qs[:4]
        ]

        espaces_stats = []
        for espace in Espace.objects.filter(
            actif=True, type__in=[Espace.Type.CHAMBRES, Espace.Type.PRODUITS]
        ).order_by("ordre", "nom"):
            e_qs = qs.filter(espace=espace)
            e_agg = e_qs.aggregate(ca=Sum("total"), ventes=Count("id"))
            espaces_stats.append(
                {
                    "slug": espace.slug,
                    "nom": espace.nom,
                    "chiffre_affaires": e_agg["ca"] or 0,
                    "ventes": e_agg["ventes"] or 0,
                }
            )

        payload = {
            "kpis": kpis,
            "top": {
                "titre": "Top ventes (tous espaces)",
                "unite": "unités",
                "lignes": [
                    {**x, "pourcentage": round(x["montant"] * 100 / maximum) if maximum else 0}
                    for x in top
                ],
            },
            "repartition": {"total": total, "lignes": lignes},
            "espaces": espaces_stats,
        }
        cache.set(cache_key, payload, 60)
        return Response(payload)

    @extend_schema(responses={200: {"type": "object"}})
    @action(detail=False, methods=["get"], url_path="evolution")
    def evolution(self, request):
        periode = request.query_params.get("periode", "jour")
        base_qs = Facture.objects.filter(espace__actif=True, statut=Facture.Statut.PAYEE)
        return Response(_construire_evolution(base_qs, periode))


class DirectionTableauBordView(APIView):
    """Statistiques globales en lecture seule pour la page Direction (contrat API.md § Direction)."""

    permission_classes = [IsAuthenticated, EstDirecteurOuAdmin]

    @extend_schema(responses={200: {"type": "object"}})
    def get(self, request):
        espaces = list(
            Espace.objects.filter(
                actif=True, type__in=[Espace.Type.CHAMBRES, Espace.Type.PRODUITS]
            ).order_by("ordre", "nom")
        )
        espaces_by_slug = {e.slug: e for e in espaces}

        espace_param = (request.query_params.get("espace") or "tous").strip()
        if espace_param != "tous" and espace_param not in espaces_by_slug:
            raise ErreurMetier("Espace inconnu.", 400)

        periode = (request.query_params.get("periode") or "semaine").strip()
        today = timezone.localdate()
        if periode == "jour":
            du = au = today
        elif periode == "semaine":
            du = today - timedelta(days=6)
            au = today
        elif periode == "mois":
            du = today - timedelta(days=29)
            au = today
        elif periode == "personnalisee":
            du_raw = (request.query_params.get("du") or "").strip()
            au_raw = (request.query_params.get("au") or "").strip()
            try:
                du = date.fromisoformat(du_raw)
                au = date.fromisoformat(au_raw)
            except ValueError as exc:
                raise ErreurMetier("Choisissez une date de début et une date de fin.", 400) from exc
            if du > au:
                raise ErreurMetier("La date de début doit précéder la date de fin.", 400)
            if au > today:
                raise ErreurMetier("La date de fin ne peut pas être dans le futur.", 400)
            if (au - du).days > 365:
                raise ErreurMetier("La période ne peut pas dépasser un an.", 400)
        else:
            raise ErreurMetier("Période inconnue.", 400)

        tz = timezone.get_current_timezone()
        n_days = (au - du).days + 1
        dt_start = timezone.make_aware(datetime.combine(du, time.min), tz)
        dt_end = timezone.make_aware(datetime.combine(au + timedelta(days=1), time.min), tz)
        prev_du = du - timedelta(days=n_days)
        prev_au = du - timedelta(days=1)
        prev_start = timezone.make_aware(datetime.combine(prev_du, time.min), tz)

        paid_qs = Facture.objects.filter(
            espace__actif=True,
            espace__type__in=[Espace.Type.CHAMBRES, Espace.Type.PRODUITS],
            statut=Facture.Statut.PAYEE,
        )
        cur_all = paid_qs.filter(emise_le__gte=dt_start, emise_le__lt=dt_end)
        prev_all = paid_qs.filter(emise_le__gte=prev_start, emise_le__lt=dt_start)

        cur_by_space = {
            row["espace__slug"]: (row["ca"] or 0, row["nb"] or 0)
            for row in cur_all.values("espace__slug").annotate(ca=Sum("total"), nb=Count("id"))
        }
        prev_by_space = {
            row["espace__slug"]: (row["ca"] or 0, row["nb"] or 0)
            for row in prev_all.values("espace__slug").annotate(ca=Sum("total"), nb=Count("id"))
        }

        total_all_spaces = sum(v[0] for v in cur_by_space.values())
        selected_slugs = [e.slug for e in espaces] if espace_param == "tous" else [espace_param]

        ca_total = sum(cur_by_space.get(s, (0, 0))[0] for s in selected_slugs)
        ca_prev = sum(prev_by_space.get(s, (0, 0))[0] for s in selected_slugs)
        nb_factures = sum(cur_by_space.get(s, (0, 0))[1] for s in selected_slugs)
        nb_prev = sum(prev_by_space.get(s, (0, 0))[1] for s in selected_slugs)
        panier_cur = round(ca_total / nb_factures) if nb_factures else 0
        panier_prev = round(ca_prev / nb_prev) if nb_prev else 0

        sel_cur_qs = cur_all if espace_param == "tous" else cur_all.filter(espace__slug=espace_param)
        evolution = []

        if n_days == 1:
            rows = (
                sel_cur_qs.annotate(tranche=TruncHour("emise_le", tzinfo=tz))
                .values("tranche", "espace__slug")
                .annotate(ca=Sum("total"))
            )
            by_bucket = {h: {s: 0 for s in selected_slugs} for h in HEURES_DIRECTION}
            for row in rows:
                h = row["tranche"].hour
                bucket = 8 if h < 10 else (22 if h >= 22 else (h // 2) * 2)
                slug = row["espace__slug"]
                if slug in by_bucket[bucket]:
                    by_bucket[bucket][slug] += row["ca"] or 0
            day_label = "Aujourd’hui" if du == today else _short_fr(du)
            for h in HEURES_DIRECTION:
                evolution.append(
                    {
                        "label": f"{h}h",
                        "long": f"{day_label} · {h}h–{h + 2}h",
                        "valeurs": by_bucket[h],
                    }
                )
        else:
            rows = (
                sel_cur_qs.annotate(jour=TruncDate("emise_le", tzinfo=tz))
                .values("jour", "espace__slug")
                .annotate(ca=Sum("total"))
            )
            by_day = {}
            for row in rows:
                by_day.setdefault(row["jour"], {})[row["espace__slug"]] = row["ca"] or 0
            if n_days <= 31:
                for i in range(n_days):
                    d = du + timedelta(days=i)
                    d_vals = by_day.get(d, {})
                    evolution.append(
                        {
                            "label": JOURS_FR[d.weekday()].lower() if n_days <= 8 else str(d.day),
                            "long": _full_day_fr(d),
                            "valeurs": {s: d_vals.get(s, 0) for s in selected_slugs},
                        }
                    )
            else:
                for start_idx in range(0, n_days, 7):
                    a = du + timedelta(days=start_idx)
                    b = du + timedelta(days=min(start_idx + 6, n_days - 1))
                    vals = {s: 0 for s in selected_slugs}
                    d = a
                    while d <= b:
                        d_vals = by_day.get(d, {})
                        for s in selected_slugs:
                            vals[s] += d_vals.get(s, 0)
                        d += timedelta(days=1)
                    evolution.append(
                        {
                            "label": _short_fr(a),
                            "long": f"Du {_short_fr(a)} au {_short_fr(b)}",
                            "valeurs": vals,
                        }
                    )

        par_espace = []
        for e in espaces:
            e_ca, e_nb = cur_by_space.get(e.slug, (0, 0))
            e_prev_ca = prev_by_space.get(e.slug, (0, 0))[0]
            par_espace.append(
                {
                    "slug": e.slug,
                    "nom": e.nom,
                    "ca": e_ca,
                    "nb_factures": e_nb,
                    "part": round(e_ca * 100 / total_all_spaces, 1) if total_all_spaces else 0,
                    "variation": _variation(e_ca, e_prev_ca),
                }
            )

        occupation = None
        include_occupation = espace_param == "tous" or espaces_by_slug[espace_param].type == Espace.Type.CHAMBRES
        if include_occupation:
            rooms_qs = Produit.objects.filter(espace__actif=True, espace__type=Espace.Type.CHAMBRES)
            total_rooms = rooms_qs.count()
            if total_rooms > 0:
                indisponibles = rooms_qs.filter(actif=False).count()
                today_start = timezone.make_aware(datetime.combine(today, time.min), tz)
                today_end = timezone.make_aware(datetime.combine(today + timedelta(days=1), time.min), tz)
                occupees = (
                    LigneFacture.objects.filter(
                        produit__espace__actif=True,
                        produit__espace__type=Espace.Type.CHAMBRES,
                        produit__actif=True,
                        facture__statut=Facture.Statut.PAYEE,
                        facture__emise_le__gte=today_start,
                        facture__emise_le__lt=today_end,
                    )
                    .values("produit_id")
                    .distinct()
                    .count()
                )
                disponibles = max(0, total_rooms - indisponibles - occupees)
                occupation = {
                    "disponibles": disponibles,
                    "occupees": occupees,
                    "indisponibles": indisponibles,
                    "total": total_rooms,
                    "taux": round(occupees * 100 / total_rooms),
                }

        return Response(
            {
                "periode": {
                    "cle": periode,
                    "libelle": _long_fr(du) if n_days == 1 else f"{_short_fr(du)} – {_long_fr(au)}",
                    "du": du.isoformat(),
                    "au": au.isoformat(),
                    "precedente": _long_fr(prev_du) if n_days == 1 else f"{_short_fr(prev_du)} – {_long_fr(prev_au)}",
                },
                "espace": espace_param,
                "ca": {
                    "total": ca_total,
                    "precedent": ca_prev,
                    "variation": _variation(ca_total, ca_prev),
                    "spark": [sum(pt["valeurs"].values()) for pt in evolution],
                },
                "factures": {
                    "nombre": nb_factures,
                    "precedent": nb_prev,
                    "variation": _variation(nb_factures, nb_prev),
                },
                "panier_moyen": {
                    "valeur": panier_cur,
                    "precedent": panier_prev,
                    "variation": _variation(panier_cur, panier_prev),
                },
                "par_espace": par_espace,
                "evolution": evolution,
                # Aucun modèle de mouvements de stock n'existe encore en base : on renvoie une liste vide honnête.
                "stock": [],
                "occupation": occupation,
            }
        )
