from django.http import Http404
from rest_framework.exceptions import NotAuthenticated


class EspaceScopedMixin:
    def initial(self, request, *args, **kwargs):
        self.format_kwarg = self.get_format_suffix(**kwargs)
        neg = self.perform_content_negotiation(request)
        request.accepted_renderer, request.accepted_media_type = neg
        self.perform_authentication(request)
        if not request.user or not request.user.is_authenticated:
            raise NotAuthenticated()
        from apps.comptes.models import AccesEspace
        try:
            self.acces = AccesEspace.objects.select_related("espace").get(utilisateur=request.user, actif=True, espace__actif=True, espace__slug=kwargs["slug"])
        except AccesEspace.DoesNotExist as exc:
            raise Http404 from exc
        self.espace, self.role = self.acces.espace, self.acces.role
        self.check_permissions(request)
        self.check_throttles(request)
