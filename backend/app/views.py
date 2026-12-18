from collections import defaultdict

from django.db.models import (
    BooleanField,
    Case,
    CharField,
    Count,
    F,
    FloatField,
    IntegerField,
    Q,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Cast, Coalesce, Round, TruncDate
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .filters import CampanhaFilter, DoacaoFilter
from .models import Campanha, Doacao, PontoColeta
from .permissions import DonoOuAdmin, SomenteAdminEscreve
from .serializers import (
    AlterarSenhaSerializer,
    CadastroSerializer,
    CampanhaSerializer,
    CampanhaWriteSerializer,
    DoacaoSerializer,
    DoacaoUpdateSerializer,
    PerfilSerializer,
    PontoColetaSerializer,
    ReceberDoacaoSerializer,
)


class CadastroView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=CadastroSerializer, responses={201: PerfilSerializer})
    def post(self, request):
        serializer = CadastroSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(PerfilSerializer(user).data, status=status.HTTP_201_CREATED)


class EuView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: PerfilSerializer})
    def get(self, request):
        return Response(PerfilSerializer(request.user).data)

    @extend_schema(request=PerfilSerializer, responses={200: PerfilSerializer})
    def patch(self, request):
        serializer = PerfilSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class AlterarSenhaView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=AlterarSenhaSerializer, responses={204: None})
    def post(self, request):
        serializer = AlterarSenhaSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['nova_senha'])
        request.user.save(update_fields=['password'])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PontoColetaViewSet(viewsets.ModelViewSet):
    serializer_class = PontoColetaSerializer
    permission_classes = [SomenteAdminEscreve]
    filterset_fields = ['ativo']
    search_fields = ['nome', 'endereco']
    ordering_fields = ['nome', 'id']
    ordering = ['nome']

    def get_queryset(self):
        if self.request.user and self.request.user.is_staff:
            return PontoColeta.objects.all()
        return PontoColeta.objects.filter(ativo=True)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.doacoes.exists():
            return Response(
                {
                    'detail': (
                        'Não é possível excluir um ponto de coleta que possui doações. '
                        'Desative-o em vez de excluir.'
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CampanhaViewSet(viewsets.ModelViewSet):
    permission_classes = [SomenteAdminEscreve]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_class = CampanhaFilter
    search_fields = ['titulo', 'descricao']
    ordering_fields = ['fim', 'percentual', 'inicio', 'id']
    ordering = ['fim', 'id']

    def get_queryset(self):
        hoje = timezone.localdate()
        return (
            Campanha.objects.prefetch_related('pontos')
            .annotate(
                arrecadado=Coalesce(
                    Sum(
                        'doacoes__quantidade_recebida',
                        filter=Q(doacoes__status='recebida'),
                    ),
                    0,
                    output_field=IntegerField(),
                ),
                prometido=Coalesce(
                    Sum(
                        'doacoes__quantidade',
                        filter=Q(doacoes__status='prometida'),
                    ),
                    0,
                    output_field=IntegerField(),
                ),
            )
            .annotate(
                percentual=Round(
                    Cast(F('arrecadado'), FloatField())
                    * 100.0
                    / Cast(F('meta'), FloatField()),
                    1,
                ),
                situacao=Case(
                    When(inicio__gt=hoje, then=Value('em_breve')),
                    When(fim__lt=hoje, then=Value('encerrada')),
                    default=Value('ativa'),
                    output_field=CharField(),
                ),
            )
        )

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return CampanhaWriteSerializer
        return CampanhaSerializer

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.doacoes.exists():
            return Response(
                {'detail': 'Não é possível excluir uma campanha que já possui doações.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(responses={200: dict})
    @action(detail=True, methods=['get'], permission_classes=[AllowAny])
    def mural(self, request, pk=None):
        campanha = self.get_object()
        doacoes = (
            campanha.doacoes.filter(status='recebida')
            .select_related('doador')
            .order_by('-recebida_em', '-id')[:20]
        )
        itens = []
        for d in doacoes:
            if d.anonima:
                nome = 'Anônimo'
            else:
                base = (d.doador.first_name or '').strip()
                nome = base.split()[0] if base else d.doador.username.split('@')[0]
            itens.append({
                'id': d.id,
                'doador': nome,
                'quantidade': d.quantidade_recebida,
                'unidade': campanha.unidade,
                'data': d.recebida_em,
            })
        return Response(itens)

    @extend_schema(responses={200: dict})
    @action(detail=True, methods=['get'], permission_classes=[AllowAny])
    def progresso(self, request, pk=None):
        campanha = self.get_object()
        por_dia = (
            campanha.doacoes.filter(status='recebida', recebida_em__isnull=False)
            .annotate(dia=TruncDate('recebida_em'))
            .values('dia')
            .annotate(quantidade=Coalesce(Sum('quantidade_recebida'), 0))
            .order_by('dia')
        )
        acumulado = 0
        serie = []
        for row in por_dia:
            qtd = int(row['quantidade'] or 0)
            acumulado += qtd
            serie.append({
                'data': row['dia'].isoformat(),
                'quantidade': qtd,
                'acumulado': acumulado,
            })
        return Response(serie)


class DoacaoViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    filterset_class = DoacaoFilter
    search_fields = ['doador__first_name', 'doador__username', 'doador__email']
    ordering_fields = ['data_prevista', 'recebida_em', 'atrasada', 'id']
    ordering = ['-atrasada', 'data_prevista', '-id']
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Doacao.objects.none()
        hoje = timezone.localdate()
        qs = Doacao.objects.select_related('doador', 'campanha', 'ponto').annotate(
            atrasada=Case(
                When(status='prometida', data_prevista__lt=hoje, then=Value(True)),
                default=Value(False),
                output_field=BooleanField(),
            )
        )
        if self.request.user and self.request.user.is_staff:
            return qs
        return qs.filter(doador=self.request.user)

    def get_permissions(self):
        if self.action == 'receber':
            return [IsAuthenticated(), IsAdminUser()]
        if self.action in ['retrieve', 'update', 'partial_update', 'cancelar']:
            return [IsAuthenticated(), DonoOuAdmin()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.action in ['update', 'partial_update']:
            return DoacaoUpdateSerializer
        if self.action == 'receber':
            return ReceberDoacaoSerializer
        return DoacaoSerializer

    def perform_create(self, serializer):
        serializer.save(doador=self.request.user, status='prometida')

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.status != 'prometida':
            return Response(
                {'detail': 'Só é possível editar doações com status prometida.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().update(request, *args, **kwargs)

    @extend_schema(request=ReceberDoacaoSerializer, responses={200: DoacaoSerializer})
    @action(detail=True, methods=['post'])
    def receber(self, request, pk=None):
        doacao = self.get_object()
        if doacao.status != 'prometida':
            return Response(
                {'detail': 'Apenas doações prometidas podem ser confirmadas como recebidas.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = ReceberDoacaoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        doacao.status = 'recebida'
        doacao.quantidade_recebida = serializer.validated_data['quantidade_recebida']
        doacao.recebida_em = timezone.now()
        doacao.save(update_fields=['status', 'quantidade_recebida', 'recebida_em'])

        refreshed = self.get_queryset().get(pk=doacao.pk)
        return Response(DoacaoSerializer(refreshed, context={'request': request}).data)

    @extend_schema(request=None, responses={200: DoacaoSerializer})
    @action(detail=True, methods=['post'])
    def cancelar(self, request, pk=None):
        doacao = self.get_object()
        if doacao.status != 'prometida':
            return Response(
                {'detail': 'Apenas doações prometidas podem ser canceladas.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        doacao.status = 'cancelada'
        doacao.save(update_fields=['status'])

        refreshed = self.get_queryset().get(pk=doacao.pk)
        return Response(DoacaoSerializer(refreshed, context={'request': request}).data)

    @extend_schema(
        parameters=[
            OpenApiParameter(name='incluir_prometidas', type=bool, required=False)
        ],
        responses={200: dict},
    )
    @action(detail=False, methods=['get'])
    def resumo(self, request):
        minhas = Doacao.objects.filter(doador=request.user).exclude(status='cancelada')
        campanhas_apoiadas = minhas.values('campanha_id').distinct().count()

        agregados = minhas.values('campanha__categoria').annotate(
            recebido=Coalesce(
                Sum('quantidade_recebida', filter=Q(status='recebida')),
                0,
                output_field=IntegerField(),
            ),
            prometido=Coalesce(
                Sum('quantidade', filter=Q(status='prometida')),
                0,
                output_field=IntegerField(),
            ),
            doacoes_recebidas=Count('id', filter=Q(status='recebida')),
            doacoes_prometidas=Count('id', filter=Q(status='prometida')),
            campanhas=Count('campanha_id', distinct=True),
        )

        labels = dict(Campanha.CATEGORIA_CHOICES)
        mapa = defaultdict(lambda: {
            'recebido': 0,
            'prometido': 0,
            'doacoes_recebidas': 0,
            'doacoes_prometidas': 0,
            'campanhas': 0,
        })
        for item in agregados:
            cat = item['campanha__categoria']
            mapa[cat] = {
                'recebido': int(item['recebido'] or 0),
                'prometido': int(item['prometido'] or 0),
                'doacoes_recebidas': int(item['doacoes_recebidas'] or 0),
                'doacoes_prometidas': int(item['doacoes_prometidas'] or 0),
                'campanhas': int(item['campanhas'] or 0),
            }

        por_categoria = []
        total_recebido = 0
        total_prometido = 0
        for codigo, label in Campanha.CATEGORIA_CHOICES:
            dados = mapa[codigo]
            total_recebido += dados['recebido']
            total_prometido += dados['prometido']
            if dados['recebido'] or dados['prometido']:
                por_categoria.append({
                    'categoria': codigo,
                    'label': label,
                    'recebido': dados['recebido'],
                    'prometido': dados['prometido'],
                    'total': dados['recebido'],
                    'campanhas': dados['campanhas'],
                })

        return Response({
            'campanhas_apoiadas': campanhas_apoiadas,
            'total_doacoes': minhas.count(),
            'total_recebidas': minhas.filter(status='recebida').count(),
            'total_prometidas': minhas.filter(status='prometida').count(),
            'quantidade_recebida_total': total_recebido,
            'quantidade_prometida_total': total_prometido,
            'por_categoria': por_categoria,
        })
