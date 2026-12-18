from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Sum
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import Campanha, Doacao, PontoColeta

User = get_user_model()

MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB


def _validar_texto_obrigatorio(value, mensagem):
    texto = (value or '').strip()
    if not texto:
        raise serializers.ValidationError(mensagem)
    return texto


def _validar_ponto_e_data_doacao(campanha, ponto, data_prevista):
    hoje = timezone.localdate()

    if campanha.situacao_calculada != Campanha.Situacao.ATIVA:
        raise serializers.ValidationError({
            'campanha': 'Só é possível doar para campanhas ativas.'
        })

    if not ponto.ativo or not campanha.pontos.filter(pk=ponto.pk).exists():
        raise serializers.ValidationError({
            'ponto': 'O ponto de coleta selecionado não pertence a esta campanha ou está inativo.'
        })

    if data_prevista < hoje or data_prevista > campanha.fim:
        raise serializers.ValidationError({
            'data_prevista': 'A data prevista deve estar entre hoje e o término da campanha.'
        })


class CadastroSerializer(serializers.Serializer):
    nome = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    senha = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate_nome(self, value):
        return _validar_texto_obrigatorio(value, 'Informe seu nome.')

    def validate_email(self, value):
        email = value.strip().lower()
        if (
            User.objects.filter(email__iexact=email).exists()
            or User.objects.filter(username__iexact=email).exists()
        ):
            raise serializers.ValidationError('Já existe uma conta cadastrada com este e-mail.')
        return email

    def validate(self, attrs):
        temp_user = User(
            username=attrs['email'],
            email=attrs['email'],
            first_name=attrs['nome'],
        )
        try:
            validate_password(attrs['senha'], user=temp_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'senha': list(exc.messages)})
        return attrs

    def create(self, validated_data):
        email = validated_data['email']
        return User.objects.create_user(
            username=email,
            email=email,
            password=validated_data['senha'],
            first_name=validated_data['nome'],
            is_staff=False,
        )


class PerfilSerializer(serializers.ModelSerializer):
    nome = serializers.CharField(source='first_name', max_length=150)

    class Meta:
        model = User
        fields = ['id', 'nome', 'email', 'is_staff']
        read_only_fields = ['id', 'email', 'is_staff']

    def validate_nome(self, value):
        return _validar_texto_obrigatorio(value, 'O nome não pode ficar em branco.')


class AlterarSenhaSerializer(serializers.Serializer):
    senha_atual = serializers.CharField(write_only=True, style={'input_type': 'password'})
    nova_senha = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate_senha_atual(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Senha atual incorreta.')
        return value

    def validate(self, attrs):
        user = self.context['request'].user
        if attrs['nova_senha'] == attrs['senha_atual']:
            raise serializers.ValidationError({
                'nova_senha': ['A nova senha deve ser diferente da senha atual.']
            })
        try:
            validate_password(attrs['nova_senha'], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'nova_senha': list(exc.messages)})
        return attrs


class PontoColetaSerializer(serializers.ModelSerializer):
    class Meta:
        model = PontoColeta
        fields = ['id', 'nome', 'endereco', 'horario', 'ativo']

    def validate_nome(self, value):
        return _validar_texto_obrigatorio(value, 'Informe o nome do ponto de coleta.')

    def validate_endereco(self, value):
        return _validar_texto_obrigatorio(value, 'Informe o endereço do ponto de coleta.')

    def validate_horario(self, value):
        return _validar_texto_obrigatorio(value, 'Informe o horário de funcionamento.')


class CampanhaSerializer(serializers.ModelSerializer):
    pontos = PontoColetaSerializer(many=True, read_only=True)
    categoria_display = serializers.CharField(source='get_categoria_display', read_only=True)
    arrecadado = serializers.SerializerMethodField()
    prometido = serializers.SerializerMethodField()
    percentual = serializers.SerializerMethodField()
    situacao = serializers.SerializerMethodField()
    total_doacoes = serializers.SerializerMethodField()

    class Meta:
        model = Campanha
        fields = [
            'id',
            'titulo',
            'descricao',
            'categoria',
            'categoria_display',
            'unidade',
            'meta',
            'inicio',
            'fim',
            'imagem',
            'pontos',
            'arrecadado',
            'prometido',
            'percentual',
            'situacao',
            'total_doacoes',
        ]

    @extend_schema_field(serializers.IntegerField())
    def get_arrecadado(self, obj):
        if hasattr(obj, 'arrecadado'):
            return int(obj.arrecadado or 0)
        return int(
            obj.doacoes.filter(status=Doacao.Status.RECEBIDA).aggregate(
                total=Sum('quantidade_recebida')
            )['total']
            or 0
        )

    @extend_schema_field(serializers.IntegerField())
    def get_prometido(self, obj):
        if hasattr(obj, 'prometido'):
            return int(obj.prometido or 0)
        return int(
            obj.doacoes.filter(status=Doacao.Status.PROMETIDA).aggregate(
                total=Sum('quantidade')
            )['total']
            or 0
        )

    @extend_schema_field(serializers.FloatField())
    def get_percentual(self, obj):
        if hasattr(obj, 'percentual') and obj.percentual is not None:
            return round(float(obj.percentual), 1)
        arrecadado = self.get_arrecadado(obj)
        return round((arrecadado / obj.meta) * 100.0, 1) if obj.meta else 0.0

    @extend_schema_field(serializers.CharField())
    def get_situacao(self, obj):
        if hasattr(obj, 'situacao') and obj.situacao:
            return obj.situacao
        return obj.situacao_calculada

    @extend_schema_field(serializers.IntegerField())
    def get_total_doacoes(self, obj):
        if hasattr(obj, 'total_doacoes') and obj.total_doacoes is not None:
            return int(obj.total_doacoes)
        return obj.doacoes.count()


class CampanhaWriteSerializer(serializers.ModelSerializer):
    pontos = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=PontoColeta.objects.all(),
        required=True,
        allow_empty=False,
        error_messages={
            'empty': 'Selecione pelo menos um ponto de coleta.',
            'required': 'Selecione pelo menos um ponto de coleta.',
        },
    )

    class Meta:
        model = Campanha
        fields = [
            'id',
            'titulo',
            'descricao',
            'categoria',
            'unidade',
            'meta',
            'inicio',
            'fim',
            'imagem',
            'pontos',
        ]

    def validate_titulo(self, value):
        return _validar_texto_obrigatorio(value, 'Informe o título da campanha.')

    def validate_descricao(self, value):
        return _validar_texto_obrigatorio(value, 'Informe a descrição da campanha.')

    def validate_unidade(self, value):
        return _validar_texto_obrigatorio(value, 'Informe a unidade da meta (ex.: kg, peças).')

    def validate_imagem(self, value):
        if value and getattr(value, 'size', 0) > MAX_IMAGE_SIZE_BYTES:
            raise serializers.ValidationError('A imagem deve ter no máximo 5 MB.')
        return value

    def validate(self, attrs):
        inicio = attrs.get('inicio', getattr(self.instance, 'inicio', None))
        fim = attrs.get('fim', getattr(self.instance, 'fim', None))
        if inicio and fim and fim <= inicio:
            raise serializers.ValidationError({
                'fim': 'A data de término deve ser posterior à data de início.'
            })
        if 'pontos' in attrs and not attrs['pontos']:
            raise serializers.ValidationError({
                'pontos': 'Selecione pelo menos um ponto de coleta.'
            })
        return attrs

    def to_representation(self, instance):
        return CampanhaSerializer(instance, context=self.context).data


class MuralItemSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    doador = serializers.CharField()
    quantidade = serializers.IntegerField()
    unidade = serializers.CharField()
    data = serializers.DateTimeField()


class ProgressoDiaSerializer(serializers.Serializer):
    data = serializers.DateField()
    quantidade = serializers.IntegerField()
    acumulado = serializers.IntegerField()


class DoadorResumoSerializer(serializers.ModelSerializer):
    nome = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'nome', 'email']

    @extend_schema_field(serializers.CharField())
    def get_nome(self, obj):
        return obj.first_name or obj.username


class CampanhaResumoSerializer(serializers.ModelSerializer):
    situacao = serializers.SerializerMethodField()

    class Meta:
        model = Campanha
        fields = ['id', 'titulo', 'categoria', 'unidade', 'meta', 'fim', 'situacao']

    @extend_schema_field(serializers.CharField())
    def get_situacao(self, obj):
        return obj.situacao_calculada


class DoacaoSerializer(serializers.ModelSerializer):
    doador = DoadorResumoSerializer(read_only=True)
    campanha_detalhes = CampanhaResumoSerializer(source='campanha', read_only=True)
    ponto_detalhes = PontoColetaSerializer(source='ponto', read_only=True)
    atrasada = serializers.SerializerMethodField()

    class Meta:
        model = Doacao
        fields = [
            'id',
            'doador',
            'campanha',
            'campanha_detalhes',
            'ponto',
            'ponto_detalhes',
            'descricao',
            'quantidade',
            'data_prevista',
            'status',
            'quantidade_recebida',
            'recebida_em',
            'anonima',
            'atrasada',
            'criada_em',
        ]
        read_only_fields = [
            'id',
            'doador',
            'status',
            'quantidade_recebida',
            'recebida_em',
            'atrasada',
            'criada_em',
        ]

    @extend_schema_field(serializers.BooleanField())
    def get_atrasada(self, obj):
        if hasattr(obj, 'atrasada') and obj.atrasada is not None:
            return bool(obj.atrasada)
        return obj.atrasada_calculada

    def validate_descricao(self, value):
        return _validar_texto_obrigatorio(value, 'Descreva o que você vai doar.')

    def validate(self, attrs):
        _validar_ponto_e_data_doacao(
            campanha=attrs['campanha'],
            ponto=attrs['ponto'],
            data_prevista=attrs['data_prevista'],
        )
        return attrs


class DoacaoUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Doacao
        fields = ['ponto', 'descricao', 'quantidade', 'data_prevista', 'anonima']

    def validate_descricao(self, value):
        return _validar_texto_obrigatorio(value, 'Descreva o que você vai doar.')

    def validate(self, attrs):
        instance = self.instance
        if instance.status != Doacao.Status.PROMETIDA:
            raise serializers.ValidationError({
                'detail': 'Só é possível editar doações com status prometida.'
            })

        campanha = instance.campanha
        ponto = attrs.get('ponto', instance.ponto)
        data_prevista = attrs.get('data_prevista', instance.data_prevista)

        _validar_ponto_e_data_doacao(
            campanha=campanha,
            ponto=ponto,
            data_prevista=data_prevista,
        )
        return attrs

    def to_representation(self, instance):
        return DoacaoSerializer(instance, context=self.context).data


class ReceberDoacaoSerializer(serializers.Serializer):
    quantidade_recebida = serializers.IntegerField(
        min_value=1,
        error_messages={
            'min_value': 'A quantidade recebida deve ser de pelo menos 1.',
            'required': 'Informe a quantidade recebida.',
            'invalid': 'Informe um número inteiro válido.',
            'null': 'Informe a quantidade recebida.',
        },
    )


class ResumoCategoriaSerializer(serializers.Serializer):
    categoria = serializers.CharField()
    label = serializers.CharField()
    recebido = serializers.IntegerField()
    prometido = serializers.IntegerField()
    total = serializers.IntegerField()
    campanhas = serializers.IntegerField()


class ResumoDoadorSerializer(serializers.Serializer):
    campanhas_apoiadas = serializers.IntegerField()
    total_doacoes = serializers.IntegerField()
    total_recebidas = serializers.IntegerField()
    total_prometidas = serializers.IntegerField()
    quantidade_recebida_total = serializers.IntegerField()
    quantidade_prometida_total = serializers.IntegerField()
    por_categoria = ResumoCategoriaSerializer(many=True)
