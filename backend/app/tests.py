import shutil
import tempfile
from datetime import timedelta
from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Campanha, Doacao, PontoColeta

User = get_user_model()
TEMP_MEDIA_ROOT = tempfile.mkdtemp(prefix='campanhas_test_media_')


def gerar_imagem_teste(nome='teste.png'):
    buf = BytesIO()
    Image.new('RGB', (120, 80), (30, 120, 90)).save(buf, format='PNG')
    return SimpleUploadedFile(nome, buf.getvalue(), content_type='image/png')


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT)
class CampanhasDoacaoAPITests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)
    def setUp(self):
        self.hoje = timezone.localdate()
        self.admin = User.objects.create_user(
            username='admin@teste.org',
            email='admin@teste.org',
            password='AdminPassword123!',
            first_name='Admin Sistema',
            is_staff=True,
        )
        self.doador1 = User.objects.create_user(
            username='maria@teste.org',
            email='maria@teste.org',
            password='DoadorPassword123!',
            first_name='Maria Silva',
        )
        self.doador2 = User.objects.create_user(
            username='joao@teste.org',
            email='joao@teste.org',
            password='DoadorPassword123!',
            first_name='João Souza',
        )

        self.ponto_ativo = PontoColeta.objects.create(
            nome='Ponto Central',
            endereco='Rua A, 100',
            horario='8h às 17h',
            ativo=True,
        )
        self.ponto_inativo = PontoColeta.objects.create(
            nome='Ponto Inativo',
            endereco='Rua B, 200',
            horario='9h às 12h',
            ativo=False,
        )
        self.ponto_outro = PontoColeta.objects.create(
            nome='Ponto Sul',
            endereco='Rua C, 300',
            horario='10h às 18h',
            ativo=True,
        )

        self.campanha_ativa = Campanha.objects.create(
            titulo='Campanha Alimentos',
            descricao='Arrecadação de alimentos',
            categoria='alimentos',
            unidade='kg',
            meta=50,
            inicio=self.hoje - timedelta(days=5),
            fim=self.hoje + timedelta(days=10),
            imagem=gerar_imagem_teste('c1.png'),
        )
        self.campanha_ativa.pontos.set([self.ponto_ativo, self.ponto_inativo])

        self.campanha_futura = Campanha.objects.create(
            titulo='Campanha Livros Futura',
            descricao='Em breve livros',
            categoria='livros',
            unidade='livros',
            meta=100,
            inicio=self.hoje + timedelta(days=3),
            fim=self.hoje + timedelta(days=20),
            imagem=gerar_imagem_teste('c2.png'),
        )
        self.campanha_futura.pontos.set([self.ponto_ativo])

        self.campanha_encerrada = Campanha.objects.create(
            titulo='Campanha Encerrada',
            descricao='Já terminou',
            categoria='agasalhos',
            unidade='peças',
            meta=40,
            inicio=self.hoje - timedelta(days=20),
            fim=self.hoje - timedelta(days=2),
            imagem=gerar_imagem_teste('c3.png'),
        )
        self.campanha_encerrada.pontos.set([self.ponto_outro])

    def _autenticar(self, user):
        self.client.force_authenticate(user=user)

    def test_fluxo_autenticacao(self):
        # Cadastro
        res = self.client.post('/api/auth/cadastro/', {
            'nome': 'Ana Clara',
            'email': 'ana@teste.org',
            'senha': 'SenhaForte2026!',
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res.data['is_staff'])

        # E-mail duplicado
        res_dup = self.client.post('/api/auth/cadastro/', {
            'nome': 'Ana 2',
            'email': 'ANA@teste.org',
            'senha': 'SenhaForte2026!',
        })
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Login
        login_res = self.client.post('/api/auth/login/', {
            'username': 'ana@teste.org',
            'password': 'SenhaForte2026!',
        })
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        access = login_res.data['access']
        refresh = login_res.data['refresh']

        # Renovar token
        renovar_res = self.client.post('/api/auth/renovar/', {'refresh': refresh})
        self.assertEqual(renovar_res.status_code, status.HTTP_200_OK)
        self.assertIn('access', renovar_res.data)

        # Eu GET & PATCH
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        eu_res = self.client.get('/api/auth/eu/')
        self.assertEqual(eu_res.status_code, status.HTTP_200_OK)
        self.assertEqual(eu_res.data['nome'], 'Ana Clara')

        patch_res = self.client.patch('/api/auth/eu/', {'nome': 'Ana Clara Lima'})
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['nome'], 'Ana Clara Lima')

        # Alterar senha
        bad_pwd = self.client.post('/api/auth/alterar-senha/', {
            'senha_atual': 'errada',
            'nova_senha': 'NovaSenhaForte2026!',
        })
        self.assertEqual(bad_pwd.status_code, status.HTTP_400_BAD_REQUEST)

        ok_pwd = self.client.post('/api/auth/alterar-senha/', {
            'senha_atual': 'SenhaForte2026!',
            'nova_senha': 'NovaSenhaForte2026!',
        })
        self.assertEqual(ok_pwd.status_code, status.HTTP_204_NO_CONTENT)

    def test_pontos_permissoes_e_exclusao_com_doacao(self):
        # Público vê somente pontos ativos
        res_pub = self.client.get('/api/pontos/')
        self.assertEqual(res_pub.status_code, status.HTTP_200_OK)
        self.assertEqual(res_pub.data['count'], 2)

        # Doador não pode criar ponto
        self._autenticar(self.doador1)
        res_forb = self.client.post('/api/pontos/', {
            'nome': 'Ponto Novo',
            'endereco': 'Rua X',
            'horario': '8h',
        })
        self.assertEqual(res_forb.status_code, status.HTTP_403_FORBIDDEN)

        # Admin vê todos (inclusive inativos) e cria novo
        self._autenticar(self.admin)
        res_adm = self.client.get('/api/pontos/')
        self.assertEqual(res_adm.data['count'], 3)

        # Excluir ponto com doação falha com 400
        Doacao.objects.create(
            doador=self.doador1,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Arroz',
            quantidade=5,
            data_prevista=self.hoje,
        )
        res_del = self.client.delete(f'/api/pontos/{self.ponto_ativo.id}/')
        self.assertEqual(res_del.status_code, status.HTTP_400_BAD_REQUEST)

        # Excluir ponto sem doação funciona
        res_del_ok = self.client.delete(f'/api/pontos/{self.ponto_outro.id}/')
        self.assertEqual(res_del_ok.status_code, status.HTTP_204_NO_CONTENT)

    def test_campanhas_filtros_calculos_mural_progresso(self):
        # Criar doações recebidas (incluindo >100%) e prometidas
        d1 = Doacao.objects.create(
            doador=self.doador1,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Feijão',
            quantidade=30,
            data_prevista=self.hoje - timedelta(days=2),
            status='recebida',
            quantidade_recebida=35,
            recebida_em=timezone.now() - timedelta(days=2),
            anonima=False,
        )
        Doacao.objects.create(
            doador=self.doador2,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Arroz',
            quantidade=20,
            data_prevista=self.hoje,
            status='recebida',
            quantidade_recebida=25,
            recebida_em=timezone.now(),
            anonima=True,
        )
        Doacao.objects.create(
            doador=self.doador1,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Macarrão',
            quantidade=10,
            data_prevista=self.hoje + timedelta(days=2),
            status='prometida',
        )

        # Lista filtrada por situação
        res = self.client.get('/api/campanhas/?situacao=ativa')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['count'], 1)
        camp = res.data['results'][0]
        self.assertEqual(camp['arrecadado'], 60)
        self.assertEqual(camp['prometido'], 10)
        self.assertEqual(camp['percentual'], 120.0)
        self.assertEqual(camp['situacao'], 'ativa')

        # Mural respeita anonimato e primeiro nome
        mural = self.client.get(f'/api/campanhas/{self.campanha_ativa.id}/mural/')
        self.assertEqual(mural.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mural.data), 2)
        nomes = [m['doador'] for m in mural.data]
        self.assertIn('Anônimo', nomes)
        self.assertIn('Maria', nomes)

        # Progresso por dia
        prog = self.client.get(f'/api/campanhas/{self.campanha_ativa.id}/progresso/')
        self.assertEqual(prog.status_code, status.HTTP_200_OK)
        self.assertEqual(len(prog.data), 2)
        self.assertEqual(prog.data[-1]['acumulado'], 60)

        # Admin não pode excluir campanha com doações
        self._autenticar(self.admin)
        del_camp = self.client.delete(f'/api/campanhas/{self.campanha_ativa.id}/')
        self.assertEqual(del_camp.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin cria nova campanha com multipart
        create_camp = self.client.post(
            '/api/campanhas/',
            {
                'titulo': 'Nova Campanha',
                'descricao': 'Teste',
                'categoria': 'higiene',
                'unidade': 'itens',
                'meta': 20,
                'inicio': self.hoje.isoformat(),
                'fim': (self.hoje + timedelta(days=5)).isoformat(),
                'imagem': gerar_imagem_teste('nova.png'),
                'pontos': [self.ponto_ativo.id],
            },
            format='multipart',
        )
        self.assertEqual(create_camp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(create_camp.data['pontos']), 1)

        # Validação fim <= inicio
        bad_camp = self.client.post(
            '/api/campanhas/',
            {
                'titulo': 'Datas inválidas',
                'descricao': 'Teste',
                'categoria': 'higiene',
                'unidade': 'itens',
                'meta': 20,
                'inicio': self.hoje.isoformat(),
                'fim': self.hoje.isoformat(),
                'imagem': gerar_imagem_teste('bad.png'),
                'pontos': [self.ponto_ativo.id],
            },
            format='multipart',
        )
        self.assertEqual(bad_camp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('fim', bad_camp.data)

    def test_doacoes_regras_ciclo_de_vida_e_resumo(self):
        self._autenticar(self.doador1)

        # Bloqueia campanha não ativa
        res_futura = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_futura.id,
            'ponto': self.ponto_ativo.id,
            'descricao': 'Livros',
            'quantidade': 5,
            'data_prevista': (self.hoje + timedelta(days=5)).isoformat(),
        })
        self.assertEqual(res_futura.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('campanha', res_futura.data)

        # Bloqueia ponto inativo ou fora da campanha
        res_ponto_inativo = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_inativo.id,
            'descricao': 'Arroz',
            'quantidade': 5,
            'data_prevista': self.hoje.isoformat(),
        })
        self.assertEqual(res_ponto_inativo.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('ponto', res_ponto_inativo.data)

        res_ponto_fora = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_outro.id,
            'descricao': 'Arroz',
            'quantidade': 5,
            'data_prevista': self.hoje.isoformat(),
        })
        self.assertEqual(res_ponto_fora.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('ponto', res_ponto_fora.data)

        # Bloqueia data fora do intervalo
        res_data = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_ativo.id,
            'descricao': 'Arroz',
            'quantidade': 5,
            'data_prevista': (self.hoje + timedelta(days=30)).isoformat(),
        })
        self.assertEqual(res_data.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('data_prevista', res_data.data)

        # Criação válida
        res_ok = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_ativo.id,
            'descricao': '5 kg de arroz',
            'quantidade': 5,
            'data_prevista': (self.hoje + timedelta(days=2)).isoformat(),
            'status': 'recebida',  # deve ser ignorado pois é read-only
        })
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_ok.data['status'], 'prometida')
        doacao_id = res_ok.data['id']

        # Edição pelo dono enquanto prometida
        res_patch = self.client.patch(f'/api/doacoes/{doacao_id}/', {
            'quantidade': 8,
            'descricao': '8 kg de arroz',
        })
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data['quantidade'], 8)

        # Outro doador não vê nem altera
        self._autenticar(self.doador2)
        res_list_d2 = self.client.get('/api/doacoes/')
        self.assertEqual(res_list_d2.data['count'], 0)
        res_get_d2 = self.client.get(f'/api/doacoes/{doacao_id}/')
        self.assertEqual(res_get_d2.status_code, status.HTTP_404_NOT_FOUND)

        # Doador não pode confirmar recebimento
        self._autenticar(self.doador1)
        res_rec_d1 = self.client.post(f'/api/doacoes/{doacao_id}/receber/', {'quantidade_recebida': 8})
        self.assertEqual(res_rec_d1.status_code, status.HTTP_403_FORBIDDEN)

        # Admin confirma recebimento com quantidade diferente
        self._autenticar(self.admin)
        res_rec_adm = self.client.post(f'/api/doacoes/{doacao_id}/receber/', {'quantidade_recebida': 10})
        self.assertEqual(res_rec_adm.status_code, status.HTTP_200_OK)
        self.assertEqual(res_rec_adm.data['status'], 'recebida')
        self.assertEqual(res_rec_adm.data['quantidade_recebida'], 10)
        self.assertIsNotNone(res_rec_adm.data['recebida_em'])

        # Não pode editar nem cancelar nem receber novamente após recebida
        self._autenticar(self.doador1)
        self.assertEqual(
            self.client.patch(f'/api/doacoes/{doacao_id}/', {'quantidade': 12}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(f'/api/doacoes/{doacao_id}/cancelar/').status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Resumo do doador
        resumo = self.client.get('/api/doacoes/resumo/')
        self.assertEqual(resumo.status_code, status.HTTP_200_OK)
        self.assertEqual(resumo.data['campanhas_apoiadas'], 1)
        self.assertEqual(resumo.data['por_categoria'][0]['recebido'], 10)

        # Atrasada filter e ordenação
        Doacao.objects.create(
            doador=self.doador2,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Atrasada',
            quantidade=3,
            data_prevista=self.hoje - timedelta(days=3),
            status='prometida',
        )
        self._autenticar(self.admin)
        atrasadas = self.client.get('/api/doacoes/?atrasada=true')
        self.assertEqual(atrasadas.status_code, status.HTTP_200_OK)
        self.assertEqual(atrasadas.data['count'], 1)
        self.assertTrue(atrasadas.data['results'][0]['atrasada'])
