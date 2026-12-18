from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Sum
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import Campanha, Doacao, PontoColeta

User = get_user_model()


class CadastroSerializer(serializers.Serializer):
    nome = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    senha = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate_nome(self, value):
        nome = value.strip()
        if not nome:
            raise serializers.ValidationError('Informe seu nome.')
        return nome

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
        user = User.objects.create_user(
            username=email,
            email=email,
            password=validated_data['senha'],
            first_name=validated_data['nome'],
            is_staff=False,
        )
        return user


class PerfilSerializer(serializers.ModelSerializer):
    nome = serializers.CharField(source='first_name', max_length=150)

    class Meta:
        model = User
        fields = ['id', 'nome', 'email', 'is_staff']
        read_only_fields = ['id', 'email', 'is_staff']

    def validate_nome(self, value):
        nome = value.strip()
        if not nome:
            raise serializers.ValidationError('O nome não pode ficar em branco.')
        return nome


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
        try:
            validate_password(attrs['nova_senha'], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'nova_senha': list(exc.messages)})
        return attrs


class PontoColetaSerializer(serializers.ModelSerializer):
    class Meta:
        model = PontoColeta
        fields = ['id', 'nome', 'endereco', 'horario', 'ativo']


class CampanhaSerializer(serializers.ModelSerializer):
    pontos = PontoColetaSerializer(many=True, read_only=True)
    categoria_display = serializers.CharField(source='get_categoria_display', read_only=True)
    arrecadado = serializers.SerializerMethodField()
    prometido = serializers.SerializerMethodField()
    percentual = serializers.SerializerMethodField()
    situacao = serializers.SerializerMethodField()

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
        ]

    @extend_schema_field(serializers.IntegerField())
    def get_arrecadado(self, obj):
        if hasattr(obj, 'arrecadado'):
            return int(obj.arrecadado or 0)
        return int(
            obj.doacoes.filter(status='recebida').aggregate(
                total=Sum('quantidade_recebida')
            )['total']
            or 0
        )

    @extend_schema_field(serializers.IntegerField())
    def get_prometido(self, obj):
        if hasattr(obj, 'prometido'):
            return int(obj.prometido or 0)
        return int(
            obj.doacoes.filter(status='prometida').aggregate(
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

    def validate(self, attrs):
        campanha = attrs.get('campanha')
        ponto = attrs.get('ponto')
        data_prevista = attrs.get('data_prevista')
        hoje = timezone.localdate()

        if campanha.situacao_calculada != 'ativa':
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

        return attrs


class DoacaoUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Doacao
        fields = ['ponto', 'descricao', 'quantidade', 'data_prevista', 'anonima']

    def validate(self, attrs):
        instance = self.instance
        if instance.status != 'prometida':
            raise serializers.ValidationError({
                'detail': 'Só é possível editar doações com status prometida.'
            })

        campanha = instance.campanha
        ponto = attrs.get('ponto', instance.ponto)
        data_prevista = attrs.get('data_prevista', instance.data_prevista)
        hoje = timezone.localdate()

        if not ponto.ativo or not campanha.pontos.filter(pk=ponto.pk).exists():
            raise serializers.ValidationError({
                'ponto': 'O ponto de coleta selecionado não pertence a esta campanha ou está inativo.'
            })

        if data_prevista < hoje or data_prevista > campanha.fim:
            raise serializers.ValidationError({
                'data_prevista': 'A data prevista deve estar entre hoje e o término da campanha.'
            })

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
        },
    )
