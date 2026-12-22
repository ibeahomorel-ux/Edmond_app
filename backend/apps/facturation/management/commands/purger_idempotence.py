from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.facturation.models import CleIdempotence


class Command(BaseCommand):
    help = "Purge les clés d'idempotence expirées (48 h par défaut)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--heures",
            type=int,
            default=48,
            help="Âge minimal (en heures) des clés à supprimer (défaut : 48).",
        )

    def handle(self, *args, **options):
        heures = options["heures"]
        if heures < 1:
            raise ValueError("La valeur --heures doit être >= 1.")
        limite = timezone.now() - timedelta(hours=heures)
        supprimees, _ = CleIdempotence.objects.filter(cree_le__lt=limite).delete()
        self.stdout.write(
            self.style.SUCCESS(f"{supprimees} clé(s) d’idempotence antérieure(s) à {heures} h supprimée(s).")
        )
