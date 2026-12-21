from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from django.core.paginator import Paginator


class PaginationEspacePro(PageNumberPagination):
    page_size_query_param, max_page_size, page_size = "taille", 50, 10

    def get_paginated_response(self, data):
        return Response({"count": self.page.paginator.count, "page": self.page.number, "pages": self.page.paginator.num_pages, "results": data})

    def paginate_queryset(self, queryset, request, view=None):
        page_size = self.get_page_size(request)
        if not page_size:
            return None
        paginator = Paginator(queryset, page_size)
        number = request.query_params.get(self.page_query_param, 1)
        try:
            number = int(number)
        except (TypeError, ValueError):
            number = 1
        number = max(1, min(number, paginator.num_pages or 1))
        self.page = paginator.page(number)
        self.request = request
        return list(self.page)


class PaginationProduits(PaginationEspacePro):
    page_size = 6
