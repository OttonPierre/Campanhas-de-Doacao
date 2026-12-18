from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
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


class Campanha(models.Model):
    CATEGORIA_CHOICES = [
        ('alimentos', 'Alimentos'),
        ('agasalhos', 'Agasalhos'),
        ('livros', 'Livros'),
        ('brinquedos', 'Brinquedos'),
        ('higiene', 'Higiene'),
    ]

    titulo = models.CharField(max_length=150)
    descricao = models.TextField()
    categoria = models.CharField(max_length=20, choices=CATEGORIA_CHOICES)
    unidade = models.CharField(max_length=20)
    meta = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    inicio = models.DateField()
    fim = models.DateField()
    imagem = models.ImageField(upload_to='campanhas/')
    pontos = models.ManyToManyField(PontoColeta, related_name='campanhas')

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
            return 'em_breve'
        if self.fim < hoje:
            return 'encerrada'
        return 'ativa'


class Doacao(models.Model):
    STATUS_CHOICES = [
        ('prometida', 'Prometida'),
        ('recebida', 'Recebida'),
        ('cancelada', 'Cancelada'),
    ]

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
        choices=STATUS_CHOICES,
        default='prometida',
    )
    quantidade_recebida = models.PositiveIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1)],
    )
    recebida_em = models.DateTimeField(null=True, blank=True)
    anonima = models.BooleanField(default=False)
    criada_em = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Doação'
        verbose_name_plural = 'Doações'
        ordering = ['data_prevista', '-id']

    def __str__(self):
        nome = self.doador.first_name or self.doador.username
        return f'{nome} - {self.campanha.titulo} ({self.get_status_display()})'

    @property
    def atrasada_calculada(self):
        return (
            self.status == 'prometida'
            and self.data_prevista < timezone.localdate()
        )
