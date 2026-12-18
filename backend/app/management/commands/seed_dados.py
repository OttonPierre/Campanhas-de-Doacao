from datetime import datetime, time, timedelta
from io import BytesIO
from pathlib import Path
import textwrap

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from app.models import Campanha, Doacao, PontoColeta

User = get_user_model()

FONT_CANDIDATES_BOLD = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/dejavu-sans-fonts/DejaVuSans-Bold.ttf',
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
]

FONT_CANDIDATES_REGULAR = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/TTF/DejaVuSans.ttf',
    '/usr/share/fonts/dejavu-sans-fonts/DejaVuSans.ttf',
    'C:/Windows/Fonts/segoeui.ttf',
    'C:/Windows/Fonts/arial.ttf',
]


def _carregar_fonte(candidatos, tamanho):
    for caminho in candidatos:
        if Path(caminho).is_file():
            try:
                return ImageFont.truetype(caminho, size=tamanho)
            except OSError:
                continue
    return ImageFont.load_default(size=tamanho)


def _gerar_imagem_campanha(titulo, subtitulo, cor_topo, cor_base, nome_arquivo):
    largura, altura = 960, 540
    img = Image.new('RGB', (largura, altura), cor_base)
    draw_rgb = ImageDraw.Draw(img)

    for y in range(altura):
        t = y / altura
        r = int(cor_topo[0] * (1 - t) + cor_base[0] * t)
        g = int(cor_topo[1] * (1 - t) + cor_base[1] * t)
        b = int(cor_topo[2] * (1 - t) + cor_base[2] * t)
        draw_rgb.line([(0, y), (largura, y)], fill=(r, g, b))

    # Overlay RGBA para transparência real nas formas geométricas
    draw = ImageDraw.Draw(img, 'RGBA')
    draw.ellipse([660, -80, 1040, 300], fill=(255, 255, 255, 38))
    draw.ellipse([-90, 310, 250, 650], fill=(255, 255, 255, 28))
    draw.rounded_rectangle(
        [64, 84, 896, 456],
        radius=28,
        fill=(255, 255, 255, 18),
        outline=(255, 255, 255, 160),
        width=3,
    )

    fonte_badge = _carregar_fonte(FONT_CANDIDATES_BOLD, 18)
    fonte_titulo = _carregar_fonte(FONT_CANDIDATES_BOLD, 42)
    fonte_sub = _carregar_fonte(FONT_CANDIDATES_REGULAR, 24)

    draw.rounded_rectangle([104, 122, 342, 162], radius=20, fill=(255, 255, 255, 42))
    draw.text((126, 131), 'REDE SOLIDÁRIA', fill=(255, 255, 255, 240), font=fonte_badge)

    linhas = textwrap.wrap(titulo, width=28)[:2]
    y_texto = 188
    for linha in linhas:
        draw.text((104, y_texto), linha, fill=(255, 255, 255, 255), font=fonte_titulo)
        y_texto += 54

    draw.text((104, y_texto + 24), subtitulo, fill=(240, 248, 255, 235), font=fonte_sub)

    buffer = BytesIO()
    img.save(buffer, format='PNG', optimize=True)
    return ContentFile(buffer.getvalue(), name=nome_arquivo)


class Command(BaseCommand):
    help = 'Popula o banco com usuários, pontos de coleta, campanhas e doações de exemplo.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--limpar',
            action='store_true',
            help='Remove campanhas, pontos e doações existentes antes de recriar.',
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if options['limpar']:
            Doacao.objects.all().delete()
            Campanha.objects.all().delete()
            PontoColeta.objects.all().delete()

        admin_user, created = User.objects.get_or_create(
            username='admin@doacao.org',
            defaults={
                'email': 'admin@doacao.org',
                'first_name': 'Carlos Administrador',
                'is_staff': True,
                'is_superuser': True,
            },
        )
        if created:
            admin_user.set_password('Admin@1234')
            admin_user.save()

        doadores = []
        usuarios_demo = [
            ('maria@doacao.org', 'Maria Silva', 'Doador@1234'),
            ('joao@doacao.org', 'João Pereira', 'Doador@1234'),
            ('ana@doacao.org', 'Ana Costa', 'Doador@1234'),
        ]
        for email, nome, senha in usuarios_demo:
            u, c = User.objects.get_or_create(
                username=email,
                defaults={
                    'email': email,
                    'first_name': nome,
                    'is_staff': False,
                },
            )
            if c:
                u.set_password(senha)
                u.save()
            doadores.append(u)

        if Campanha.objects.exists() or PontoColeta.objects.exists():
            self.stdout.write(
                self.style.WARNING(
                    'Dados já existem. Use --limpar para recriar os dados de exemplo.'
                )
            )
            return

        pontos_dados = [
            {
                'nome': 'IFRN Campus SPP — Recepção',
                'endereco': 'Av. Senador João Câmara, 1200, São Paulo do Potengi - RN',
                'horario': 'Seg a Sex, 8h às 17h',
                'ativo': True,
            },
            {
                'nome': 'Centro Comunitário Esperança',
                'endereco': 'Rua Coronel José Bernardo, 345, Centro',
                'horario': 'Seg a Sáb, 9h às 18h',
                'ativo': True,
            },
            {
                'nome': 'Biblioteca Municipal Central',
                'endereco': 'Praça da Matriz, 88, Centro',
                'horario': 'Ter a Sex, 8h às 16h',
                'ativo': True,
            },
            {
                'nome': 'Paróquia São Francisco — Salão Social',
                'endereco': 'Rua da Paz, 410, Bairro Novo',
                'horario': 'Qua a Dom, 14h às 20h',
                'ativo': True,
            },
        ]
        pontos = [PontoColeta.objects.create(**p) for p in pontos_dados]

        hoje = timezone.localdate()

        campanhas_dados = [
            {
                'titulo': 'Mesa Cheia para Todos',
                'descricao': (
                    'Arrecadação de alimentos não perecíveis (arroz, feijão, macarrão, óleo e café) '
                    'para montagem de cestas básicas destinadas a 80 famílias da zona rural.'
                ),
                'categoria': Campanha.Categoria.ALIMENTOS,
                'unidade': 'kg',
                'meta': 100,
                'inicio': hoje - timedelta(days=14),
                'fim': hoje + timedelta(days=16),
                'pontos': [pontos[0], pontos[1], pontos[3]],
                'cor_topo': (16, 120, 86),
                'cor_base': (8, 72, 54),
                'arquivo': 'mesa-cheia.png',
            },
            {
                'titulo': 'Inverno Acolhedor: Doe Agasalhos',
                'descricao': (
                    'Campanha voltada para arrecadação de casacos, cobertores e roupas de frio em bom '
                    'estado para pessoas em situação de vulnerabilidade social.'
                ),
                'categoria': Campanha.Categoria.AGASALHOS,
                'unidade': 'peças',
                'meta': 150,
                'inicio': hoje - timedelta(days=10),
                'fim': hoje + timedelta(days=20),
                'pontos': [pontos[0], pontos[1]],
                'cor_topo': (34, 92, 168),
                'cor_base': (19, 52, 102),
                'arquivo': 'inverno-acolhedor.png',
            },
            {
                'titulo': 'Kit Higiene e Dignidade',
                'descricao': (
                    'Coleta de sabonetes, cremes dentais, escovas, fraldas e itens básicos de higiene '
                    'para abrigos e casas de apoio locais.'
                ),
                'categoria': Campanha.Categoria.HIGIENE,
                'unidade': 'itens',
                'meta': 200,
                'inicio': hoje - timedelta(days=8),
                'fim': hoje + timedelta(days=12),
                'pontos': [pontos[1], pontos[3]],
                'cor_topo': (14, 134, 144),
                'cor_base': (12, 74, 88),
                'arquivo': 'kit-higiene.png',
            },
            {
                'titulo': 'Brinquedos que Transformam',
                'descricao': (
                    'Arrecadação de brinquedos novos ou seminovos, jogos educativos e bolas para '
                    'oficinas lúdicas nas comunidades atendidas.'
                ),
                'categoria': Campanha.Categoria.BRINQUEDOS,
                'unidade': 'brinquedos',
                'meta': 120,
                'inicio': hoje + timedelta(days=5),
                'fim': hoje + timedelta(days=35),
                'pontos': [pontos[0], pontos[2], pontos[3]],
                'cor_topo': (217, 119, 6),
                'cor_base': (146, 64, 14),
                'arquivo': 'brinquedos-transformam.png',
            },
            {
                'titulo': 'Leitura nas Escolas do Campo',
                'descricao': (
                    'Formação de acervos comunitários com livros infantis, juvenis e paradidáticos '
                    'para bibliotecas rurais.'
                ),
                'categoria': Campanha.Categoria.LIVROS,
                'unidade': 'livros',
                'meta': 180,
                'inicio': hoje - timedelta(days=45),
                'fim': hoje - timedelta(days=10),
                'pontos': [pontos[0], pontos[2]],
                'cor_topo': (109, 40, 217),
                'cor_base': (67, 24, 145),
                'arquivo': 'leitura-campo.png',
            },
            {
                'titulo': 'Mutirão Solidário de Cestas',
                'descricao': (
                    'Ação emergencial encerrada que garantiu suprimentos essenciais para famílias '
                    'afetadas pelas chuvas na região.'
                ),
                'categoria': Campanha.Categoria.ALIMENTOS,
                'unidade': 'kg',
                'meta': 250,
                'inicio': hoje - timedelta(days=60),
                'fim': hoje - timedelta(days=25),
                'pontos': [pontos[1], pontos[3]],
                'cor_topo': (185, 28, 28),
                'cor_base': (115, 20, 20),
                'arquivo': 'mutirao-cestas.png',
            },
        ]

        campanhas = []
        for cd in campanhas_dados:
            img = _gerar_imagem_campanha(
                cd['titulo'],
                f"Meta: {cd['meta']} {cd['unidade']} • {cd['categoria'].label}",
                cd['cor_topo'],
                cd['cor_base'],
                cd['arquivo'],
            )
            camp = Campanha.objects.create(
                titulo=cd['titulo'],
                descricao=cd['descricao'],
                categoria=cd['categoria'],
                unidade=cd['unidade'],
                meta=cd['meta'],
                inicio=cd['inicio'],
                fim=cd['fim'],
                imagem=img,
            )
            camp.pontos.set(cd['pontos'])
            campanhas.append(camp)

        def dt(dias_atras, hora=10):
            alvo = hoje - timedelta(days=dias_atras)
            naive = datetime.combine(alvo, time(hora, 30))
            return timezone.make_aware(naive, timezone.get_current_timezone())

        # Campanha 0 (Mesa Cheia - ativa, > 100% arrecadado!)
        doacoes_espec = [
            (doadores[0], campanhas[0], pontos[0], '25 kg de arroz e feijão', 25, hoje - timedelta(days=12), Doacao.Status.RECEBIDA, 25, dt(12), False),
            (doadores[1], campanhas[0], pontos[1], '30 kg de alimentos variados', 30, hoje - timedelta(days=10), Doacao.Status.RECEBIDA, 30, dt(10), True),
            (doadores[2], campanhas[0], pontos[3], '20 kg de macarrão e farinha', 20, hoje - timedelta(days=7), Doacao.Status.RECEBIDA, 22, dt(7), False),
            (doadores[0], campanhas[0], pontos[1], '35 kg de cestas básicas', 35, hoje - timedelta(days=4), Doacao.Status.RECEBIDA, 35, dt(4), False),
            (doadores[1], campanhas[0], pontos[0], '15 kg de café e açúcar', 15, hoje - timedelta(days=1), Doacao.Status.RECEBIDA, 13, dt(1), False),
            (doadores[2], campanhas[0], pontos[0], '10 kg de feijão carioca', 10, hoje - timedelta(days=2), Doacao.Status.PROMETIDA, None, None, False),
            (doadores[0], campanhas[0], pontos[3], '12 kg de arroz integral', 12, hoje + timedelta(days=3), Doacao.Status.PROMETIDA, None, None, True),
            (doadores[1], campanhas[0], pontos[1], '8 kg de leite em pó', 8, hoje + timedelta(days=2), Doacao.Status.CANCELADA, None, None, False),

            # Campanha 1 (Agasalhos - ativa, parcial)
            (doadores[1], campanhas[1], pontos[0], '24 peças entre casacos e moletons', 24, hoje - timedelta(days=8), Doacao.Status.RECEBIDA, 24, dt(8), False),
            (doadores[2], campanhas[1], pontos[1], '35 cobertores e mantas', 35, hoje - timedelta(days=5), Doacao.Status.RECEBIDA, 35, dt(5), True),
            (doadores[0], campanhas[1], pontos[0], '18 peças infantis de inverno', 18, hoje - timedelta(days=2), Doacao.Status.RECEBIDA, 20, dt(2), False),
            (doadores[1], campanhas[1], pontos[1], '15 jaquetas adultas', 15, hoje - timedelta(days=1), Doacao.Status.PROMETIDA, None, None, False),
            (doadores[2], campanhas[1], pontos[0], '22 agasalhos de lã', 22, hoje + timedelta(days=4), Doacao.Status.PROMETIDA, None, None, False),

            # Campanha 2 (Kit Higiene - ativa, inicial)
            (doadores[0], campanhas[2], pontos[1], '40 itens de higiene bucal', 40, hoje - timedelta(days=6), Doacao.Status.RECEBIDA, 40, dt(6), False),
            (doadores[2], campanhas[2], pontos[3], '30 pacotes de sabonete', 30, hoje - timedelta(days=3), Doacao.Status.RECEBIDA, 30, dt(3), True),
            (doadores[1], campanhas[2], pontos[1], '25 kits de banho', 25, hoje + timedelta(days=2), Doacao.Status.PROMETIDA, None, None, False),
            (doadores[0], campanhas[2], pontos[3], '15 pacotes de fraldas', 15, hoje + timedelta(days=5), Doacao.Status.CANCELADA, None, None, False),

            # Campanha 4 (Livros - encerrada)
            (doadores[0], campanhas[4], pontos[2], '90 livros infantis ilustrados', 90, hoje - timedelta(days=30), Doacao.Status.RECEBIDA, 90, dt(30), False),
            (doadores[2], campanhas[4], pontos[0], '75 livros juvenis e paradidáticos', 75, hoje - timedelta(days=18), Doacao.Status.RECEBIDA, 75, dt(18), True),

            # Campanha 5 (Mutirão - encerrada, > 100%)
            (doadores[1], campanhas[5], pontos[1], '150 kg de cestas', 150, hoje - timedelta(days=40), Doacao.Status.RECEBIDA, 150, dt(40), False),
            (doadores[0], campanhas[5], pontos[3], '120 kg de alimentos', 120, hoje - timedelta(days=30), Doacao.Status.RECEBIDA, 120, dt(30), False),
        ]

        for (
            doador,
            campanha,
            ponto,
            desc,
            qtd,
            data_prev,
            st,
            qtd_rec,
            rec_em,
            anonima,
        ) in doacoes_espec:
            Doacao.objects.create(
                doador=doador,
                campanha=campanha,
                ponto=ponto,
                descricao=desc,
                quantidade=qtd,
                data_prevista=data_prev,
                status=st,
                quantidade_recebida=qtd_rec,
                recebida_em=rec_em,
                anonima=anonima,
            )

        self.stdout.write(
            self.style.SUCCESS(
                'Dados de exemplo criados com sucesso! '
                '(4 pontos, 6 campanhas, 21 doações, admin@doacao.org e 3 doadores)'
            )
        )
