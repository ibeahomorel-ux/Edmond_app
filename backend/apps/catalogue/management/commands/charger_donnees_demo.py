from django.core.management import call_command
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Alias de compatibilité vers seed_demo_data."

    def add_arguments(self, parser):
        parser.add_argument("--password", type=str, default="")
        parser.add_argument("--reset-passwords", action="store_true")
        parser.add_argument("--confirm-demo", action="store_true")

    def handle(self, *args, **options):
        call_command(
            "seed_demo_data",
            password=options["password"],
            reset_passwords=options["reset_passwords"],
            confirm_demo=options["confirm_demo"],
        )
