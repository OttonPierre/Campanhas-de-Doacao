import django_filters

from .models import Campanha, Doacao


class CampanhaFilter(django_filters.FilterSet):
    categoria = django_filters.ChoiceFilter(choices=Campanha.CATEGORIA_CHOICES)
    situacao = django_filters.ChoiceFilter(
        field_name='situacao',
        choices=Campanha.SITUACAO_CHOICES,
    )
    ponto = django_filters.NumberFilter(method='filter_ponto')

    class Meta:
        model = Campanha
        fields = ['categoria', 'situacao', 'ponto']

    def filter_ponto(self, queryset, name, value):
        return queryset.filter(pontos__id=value).distinct()


class DoacaoFilter(django_filters.FilterSet):
    status = django_filters.ChoiceFilter(choices=Doacao.STATUS_CHOICES)
    campanha = django_filters.NumberFilter(field_name='campanha_id')
    ponto = django_filters.NumberFilter(field_name='ponto_id')
    data_prevista = django_filters.DateFilter(field_name='data_prevista')
    atrasada = django_filters.BooleanFilter(field_name='atrasada')

    class Meta:
        model = Doacao
        fields = ['status', 'campanha', 'ponto', 'data_prevista', 'atrasada']
