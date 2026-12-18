from django.contrib import admin

from .models import Campanha, Doacao, PontoColeta


@admin.register(PontoColeta)
class PontoColetaAdmin(admin.ModelAdmin):
    list_display = ('nome', 'endereco', 'horario', 'ativo')
    list_filter = ('ativo',)
    search_fields = ('nome', 'endereco')


@admin.register(Campanha)
class CampanhaAdmin(admin.ModelAdmin):
    list_display = ('titulo', 'categoria', 'meta', 'unidade', 'inicio', 'fim')
    list_filter = ('categoria', 'inicio', 'fim')
    search_fields = ('titulo', 'descricao')
    filter_horizontal = ('pontos',)


@admin.register(Doacao)
class DoacaoAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'doador',
        'campanha',
        'ponto',
        'quantidade',
        'quantidade_recebida',
        'data_prevista',
        'status',
        'anonima',
    )
    list_filter = ('status', 'anonima', 'campanha', 'ponto')
    search_fields = ('doador__first_name', 'doador__username', 'descricao')
