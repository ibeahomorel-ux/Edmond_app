from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class PaginationEspacePro(PageNumberPagination):
    page_size_query_param, max_page_size, page_size = "taille", 50, 10

    def get_paginated_response(self, data):
        return Response({"count": self.page.paginator.count, "page": self.page.number, "pages": self.page.paginator.num_pages, "results": data})

    def paginate_queryset(self, queryset, request, view=None):
        try:
            return super().paginate_queryset(queryset, request, view)
        except Exception as exc:
            if exc.__class__.__name__ != "NotFound":
                raise
            query = request.query_params.copy()
            query[self.page_query_param] = "1"
            request._request.GET = query
            return super().paginate_queryset(queryset, request, view)


class PaginationProduits(PaginationEspacePro):
    page_size = 6
