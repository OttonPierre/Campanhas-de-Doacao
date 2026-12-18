from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import (
    BooleanField,
    Case,
    CharField,
    Count,
    F,
    FloatField,
    IntegerField,
    OuterRef,
    Subquery,
    Sum,
    Value,
    When,
)
from django.db.models.functions import Cast, Coalesce, Round
from django.utils import timezone


class PontoColeta(models.Model):
    nome = models.CharField(max_length=100)
    endereco = models.CharField(max_length=200)
    horario = models.CharField(max_length=100)
    ativo = models.BooleanField(default=True)

    class Meta:
        verbose_name = 'Ponto de Coleta'
        verbose_name_plural = 'Pontos de Coleta'
        ordering = ['nome']

    def __str__(self):
        return self.nome


class CampanhaQuerySet(models.QuerySet):
    def com_metricas(self, referencia=None):
        """Anota arrecadado, prometido, percentual, situacao e total_doacoes via subqueries."""
        hoje = referencia or timezone.localdate()

        recebidas_subquery = (
            Doacao.objects.filter(
                campanha=OuterRef('pk'),
                status=Doacao.Status.RECEBIDA,
            )
            .values('campanha')
            .annotate(total=Sum('quantidade_recebida'))
            .values('total')[:1]
        )
        prometidas_subquery = (
            Doacao.objects.filter(
                campanha=OuterRef('pk'),
                status=Doacao.Status.PROMETIDA,
            )
            .values('campanha')
            .annotate(total=Sum('quantidade'))
            .values('total')[:1]
        )
        total_doacoes_subquery = (
            Doacao.objects.filter(campanha=OuterRef('pk'))
            .values('campanha')
            .annotate(total=Count('id'))
            .values('total')[:1]
        )

        return (
            self.annotate(
                arrecadado=Coalesce(
                    Subquery(recebidas_subquery, output_field=IntegerField()),
                    0,
                    output_field=IntegerField(),
                ),
                prometido=Coalesce(
                    Subquery(prometidas_subquery, output_field=IntegerField()),
                    0,
                    output_field=IntegerField(),
                ),
                total_doacoes=Coalesce(
                    Subquery(total_doacoes_subquery, output_field=IntegerField()),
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
                    When(inicio__gt=hoje, then=Value(Campanha.Situacao.EM_BREVE)),
                    When(fim__lt=hoje, then=Value(Campanha.Situacao.ENCERRADA)),
                    default=Value(Campanha.Situacao.ATIVA),
                    output_field=CharField(),
                ),
            )
        )


class Campanha(models.Model):
    class Categoria(models.TextChoices):
        ALIMENTOS = 'alimentos', 'Alimentos'
        AGASALHOS = 'agasalhos', 'Agasalhos'
        LIVROS = 'livros', 'Livros'
        BRINQUEDOS = 'brinquedos', 'Brinquedos'
        HIGIENE = 'higiene', 'Higiene'

    class Situacao(models.TextChoices):
        EM_BREVE = 'em_breve', 'Em breve'
        ATIVA = 'ativa', 'Ativa'
        ENCERRADA = 'encerrada', 'Encerrada'

    CATEGORIA_CHOICES = Categoria.choices
    SITUACAO_CHOICES = Situacao.choices

    titulo = models.CharField(max_length=150)
    descricao = models.TextField()
    categoria = models.CharField(max_length=20, choices=Categoria.choices)
    unidade = models.CharField(max_length=20)
    meta = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    inicio = models.DateField()
    fim = models.DateField()
    imagem = models.ImageField(upload_to='campanhas/')
    pontos = models.ManyToManyField(PontoColeta, related_name='campanhas')

    objects = CampanhaQuerySet.as_manager()

    class Meta:
        verbose_name = 'Campanha'
        verbose_name_plural = 'Campanhas'
        ordering = ['fim', 'id']

    def __str__(self):
        return self.titulo

    def clean(self):
        super().clean()
        if self.inicio and self.fim and self.fim <= self.inicio:
            raise ValidationError({
                'fim': 'A data de término deve ser posterior à data de início.'
            })

    @property
    def situacao_calculada(self):
        hoje = timezone.localdate()
        if self.inicio > hoje:
            return self.Situacao.EM_BREVE
        if self.fim < hoje:
            return self.Situacao.ENCERRADA
        return self.Situacao.ATIVA


class DoacaoQuerySet(models.QuerySet):
    def com_atrasada(self, referencia=None):
        """Anota o campo booleano `atrasada` para filtro e ordenação no banco."""
        hoje = referencia or timezone.localdate()
        return self.annotate(
            atrasada=Case(
                When(
                    status=Doacao.Status.PROMETIDA,
                    data_prevista__lt=hoje,
                    then=Value(True),
                ),
                default=Value(False),
                output_field=BooleanField(),
            )
        )


class Doacao(models.Model):
    class Status(models.TextChoices):
        PROMETIDA = 'prometida', 'Prometida'
        RECEBIDA = 'recebida', 'Recebida'
        CANCELADA = 'cancelada', 'Cancelada'

    STATUS_CHOICES = Status.choices

    doador = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='doacoes',
    )
    campanha = models.ForeignKey(
        Campanha,
        on_delete=models.PROTECT,
        related_name='doacoes',
    )
    ponto = models.ForeignKey(
        PontoColeta,
        on_delete=models.PROTECT,
        related_name='doacoes',
    )
    descricao = models.CharField(max_length=200)
    quantidade = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    data_prevista = models.DateField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PROMETIDA,
    )
    quantidade_recebida = models.PositiveIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1)],
    )
    recebida_em = models.DateTimeField(null=True, blank=True)
    anonima = models.BooleanField(default=False)
    criada_em = models.DateTimeField(auto_now_add=True)

    objects = DoacaoQuerySet.as_manager()

    class Meta:
        verbose_name = 'Doação'
        verbose_name_plural = 'Doações'
        ordering = ['data_prevista', '-id']

    def __str__(self):
        nome = self.doador.first_name or self.doador.username
        return f'{nome} - {self.campanha.titulo} ({self.get_status_display()})'

    def clean(self):
        super().clean()
        errors = {}
        if self.campanha_id and self.ponto_id:
            if not self.campanha.pontos.filter(pk=self.ponto_id).exists():
                errors['ponto'] = 'O ponto de coleta selecionado não pertence a esta campanha.'
        if self.campanha_id and self.data_prevista and self.data_prevista > self.campanha.fim:
            errors['data_prevista'] = 'A data prevista não pode ultrapassar o término da campanha.'
        if self.status == self.Status.RECEBIDA and not self.quantidade_recebida:
            errors['quantidade_recebida'] = 'Informe a quantidade recebida para doações confirmadas.'
        if errors:
            raise ValidationError(errors)

    @property
    def atrasada_calculada(self):
        return (
            self.status == self.Status.PROMETIDA
            and self.data_prevista < timezone.localdate()
        )
