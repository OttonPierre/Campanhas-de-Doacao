from datetime import datetime, time, timedelta
from io import BytesIO
import shutil
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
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
            descricao='Arrecadação de alimentos não perecíveis',
            categoria=Campanha.Categoria.ALIMENTOS,
            unidade='kg',
            meta=50,
            inicio=self.hoje - timedelta(days=5),
            fim=self.hoje + timedelta(days=10),
            imagem=gerar_imagem_teste('c1.png'),
        )
        self.campanha_ativa.pontos.set([self.ponto_ativo, self.ponto_inativo])

        self.campanha_futura = Campanha.objects.create(
            titulo='Campanha Livros Futura',
            descricao='Em breve livros para escolas',
            categoria=Campanha.Categoria.LIVROS,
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
            categoria=Campanha.Categoria.AGASALHOS,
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
        # Endpoints protegidos exigem login
        self.assertEqual(self.client.get('/api/auth/eu/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get('/api/doacoes/').status_code, status.HTTP_401_UNAUTHORIZED)

        # Senha fraca recusada no cadastro
        weak = self.client.post('/api/auth/cadastro/', {
            'nome': 'Ana Clara',
            'email': 'ana@teste.org',
            'senha': '123',
        })
        self.assertEqual(weak.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('senha', weak.data)

        # Cadastro válido
        res = self.client.post('/api/auth/cadastro/', {
            'nome': 'Ana Clara',
            'email': 'ana@teste.org',
            'senha': 'SenhaForte2026!',
        })
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res.data['is_staff'])

        # E-mail duplicado (case-insensitive)
        res_dup = self.client.post('/api/auth/cadastro/', {
            'nome': 'Ana 2',
            'email': 'ANA@teste.org',
            'senha': 'SenhaForte2026!',
        })
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', res_dup.data)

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

        # Alterar senha: senha atual incorreta
        bad_pwd = self.client.post('/api/auth/alterar-senha/', {
            'senha_atual': 'errada',
            'nova_senha': 'NovaSenhaForte2026!',
        })
        self.assertEqual(bad_pwd.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('senha_atual', bad_pwd.data)

        # Alterar senha: nova senha igual à atual
        same_pwd = self.client.post('/api/auth/alterar-senha/', {
            'senha_atual': 'SenhaForte2026!',
            'nova_senha': 'SenhaForte2026!',
        })
        self.assertEqual(same_pwd.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('nova_senha', same_pwd.data)

        # Alterar senha válida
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

        # Admin vê todos (inclusive inativos)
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
        self.assertIn('detail', res_del.data)

        # Excluir ponto sem doação funciona
        res_del_ok = self.client.delete(f'/api/pontos/{self.ponto_outro.id}/')
        self.assertEqual(res_del_ok.status_code, status.HTTP_204_NO_CONTENT)

    def test_campanhas_filtros_ordenacao_calculos_mural_progresso(self):
        # Segunda campanha ativa para testar ordenação por fim e percentual
        campanha_ativa_2 = Campanha.objects.create(
            titulo='Campanha Higiene',
            descricao='Sabonetes e escovas',
            categoria=Campanha.Categoria.HIGIENE,
            unidade='itens',
            meta=100,
            inicio=self.hoje - timedelta(days=3),
            fim=self.hoje + timedelta(days=4),
            imagem=gerar_imagem_teste('c4.png'),
        )
        campanha_ativa_2.pontos.set([self.ponto_ativo])

        # Doações recebidas (>100% na campanha_ativa) e prometidas
        tz = timezone.get_current_timezone()
        noite_local = timezone.make_aware(
            datetime.combine(self.hoje - timedelta(days=2), time(22, 30)),
            tz,
        )
        Doacao.objects.create(
            doador=self.doador1,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Feijão',
            quantidade=30,
            data_prevista=self.hoje - timedelta(days=2),
            status=Doacao.Status.RECEBIDA,
            quantidade_recebida=35,
            recebida_em=noite_local,
            anonima=False,
        )
        Doacao.objects.create(
            doador=self.doador2,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Arroz',
            quantidade=20,
            data_prevista=self.hoje,
            status=Doacao.Status.RECEBIDA,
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
            status=Doacao.Status.PROMETIDA,
        )

        # Filtro por situação + ponto + busca + ordenação por -percentual
        res = self.client.get(
            f'/api/campanhas/?situacao=ativa&ponto={self.ponto_ativo.id}&ordering=-percentual'
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['count'], 2)
        camp = res.data['results'][0]
        self.assertEqual(camp['id'], self.campanha_ativa.id)
        self.assertEqual(camp['arrecadado'], 60)
        self.assertEqual(camp['prometido'], 10)
        self.assertEqual(camp['percentual'], 120.0)
        self.assertEqual(camp['situacao'], 'ativa')
        self.assertEqual(camp['total_doacoes'], 3)

        # Ordenação por fim coloca a que termina antes primeiro
        res_fim = self.client.get('/api/campanhas/?situacao=ativa&ordering=fim')
        self.assertEqual(res_fim.data['results'][0]['id'], campanha_ativa_2.id)

        # Busca por texto na descrição
        res_search = self.client.get('/api/campanhas/?search=perecíveis')
        self.assertEqual(res_search.data['count'], 1)
        self.assertEqual(res_search.data['results'][0]['id'], self.campanha_ativa.id)

        # Situação inválida retorna 400
        res_inv = self.client.get('/api/campanhas/?situacao=inexistente')
        self.assertEqual(res_inv.status_code, status.HTTP_400_BAD_REQUEST)

        # Mural respeita anonimato e primeiro nome
        mural = self.client.get(f'/api/campanhas/{self.campanha_ativa.id}/mural/')
        self.assertEqual(mural.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mural.data), 2)
        nomes = [m['doador'] for m in mural.data]
        self.assertIn('Anônimo', nomes)
        self.assertIn('Maria', nomes)

        # Progresso por dia respeita fuso local (22:30 não vira dia seguinte)
        prog = self.client.get(f'/api/campanhas/{self.campanha_ativa.id}/progresso/')
        self.assertEqual(prog.status_code, status.HTTP_200_OK)
        self.assertEqual(len(prog.data), 2)
        self.assertEqual(prog.data[0]['data'], (self.hoje - timedelta(days=2)).isoformat())
        self.assertEqual(prog.data[0]['quantidade'], 35)
        self.assertEqual(prog.data[-1]['acumulado'], 60)

        # Meta batida (>100%) continua aceitando novas doações até fim
        self._autenticar(self.doador2)
        res_extra = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_ativo.id,
            'descricao': 'Mais 5 kg após bater meta',
            'quantidade': 5,
            'data_prevista': self.hoje.isoformat(),
        })
        self.assertEqual(res_extra.status_code, status.HTTP_201_CREATED)

        # Admin não pode excluir campanha com doações (mesmo se só houver canceladas)
        Doacao.objects.create(
            doador=self.doador1,
            campanha=campanha_ativa_2,
            ponto=self.ponto_ativo,
            descricao='Cancelada',
            quantidade=2,
            data_prevista=self.hoje,
            status=Doacao.Status.CANCELADA,
        )
        self._autenticar(self.admin)
        del_camp = self.client.delete(f'/api/campanhas/{campanha_ativa_2.id}/')
        self.assertEqual(del_camp.status_code, status.HTTP_400_BAD_REQUEST)

        # Admin pode excluir campanha sem doações
        del_futura = self.client.delete(f'/api/campanhas/{self.campanha_futura.id}/')
        self.assertEqual(del_futura.status_code, status.HTTP_204_NO_CONTENT)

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

    def test_mural_limita_ultimas_20_doacoes_recebidas(self):
        agora = timezone.now()
        for i in range(25):
            Doacao.objects.create(
                doador=self.doador1,
                campanha=self.campanha_ativa,
                ponto=self.ponto_ativo,
                descricao=f'Item {i}',
                quantidade=1,
                data_prevista=self.hoje,
                status=Doacao.Status.RECEBIDA,
                quantidade_recebida=i + 1,
                recebida_em=agora - timedelta(minutes=25 - i),
                anonima=(i % 2 == 0),
            )

        res = self.client.get(f'/api/campanhas/{self.campanha_ativa.id}/mural/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 20)
        self.assertEqual(res.data[0]['quantidade'], 25)

    def test_doacoes_regras_ciclo_de_vida_e_resumo(self):
        self._autenticar(self.doador1)

        # Bloqueia campanha não ativa (em_breve e encerrada)
        res_futura = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_futura.id,
            'ponto': self.ponto_ativo.id,
            'descricao': 'Livros',
            'quantidade': 5,
            'data_prevista': (self.hoje + timedelta(days=5)).isoformat(),
        })
        self.assertEqual(res_futura.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('campanha', res_futura.data)

        res_enc = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_encerrada.id,
            'ponto': self.ponto_outro.id,
            'descricao': 'Casacos',
            'quantidade': 2,
            'data_prevista': self.hoje.isoformat(),
        })
        self.assertEqual(res_enc.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('campanha', res_enc.data)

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

        # Bloqueia data no passado ou depois do fim
        res_data_passada = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_ativo.id,
            'descricao': 'Arroz',
            'quantidade': 5,
            'data_prevista': (self.hoje - timedelta(days=1)).isoformat(),
        })
        self.assertEqual(res_data_passada.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('data_prevista', res_data_passada.data)

        res_data = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_ativo.id,
            'descricao': 'Arroz',
            'quantidade': 5,
            'data_prevista': (self.hoje + timedelta(days=30)).isoformat(),
        })
        self.assertEqual(res_data.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('data_prevista', res_data.data)

        # Criação válida (status enviado deve ser ignorado)
        res_ok = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_ativo.id,
            'descricao': '5 kg de arroz',
            'quantidade': 5,
            'data_prevista': (self.hoje + timedelta(days=2)).isoformat(),
            'status': 'recebida',
        })
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_ok.data['status'], 'prometida')
        doacao_id = res_ok.data['id']

        # Edição pelo dono enquanto prometida (inválida e válida)
        bad_patch = self.client.patch(f'/api/doacoes/{doacao_id}/', {
            'ponto': self.ponto_outro.id,
        })
        self.assertEqual(bad_patch.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('ponto', bad_patch.data)

        res_patch = self.client.patch(f'/api/doacoes/{doacao_id}/', {
            'quantidade': 8,
            'descricao': '8 kg de arroz',
        })
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data['quantidade'], 8)

        # Outro doador não vê nem altera nem cancela
        self._autenticar(self.doador2)
        res_list_d2 = self.client.get('/api/doacoes/')
        self.assertEqual(res_list_d2.data['count'], 0)
        self.assertEqual(
            self.client.get(f'/api/doacoes/{doacao_id}/').status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.post(f'/api/doacoes/{doacao_id}/cancelar/').status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Doador não pode confirmar recebimento
        self._autenticar(self.doador1)
        res_rec_d1 = self.client.post(
            f'/api/doacoes/{doacao_id}/receber/',
            {'quantidade_recebida': 8},
        )
        self.assertEqual(res_rec_d1.status_code, status.HTTP_403_FORBIDDEN)

        # Admin valida quantidade_recebida >= 1
        self._autenticar(self.admin)
        bad_rec = self.client.post(
            f'/api/doacoes/{doacao_id}/receber/',
            {'quantidade_recebida': 0},
        )
        self.assertEqual(bad_rec.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('quantidade_recebida', bad_rec.data)

        # Admin confirma recebimento com quantidade diferente
        res_rec_adm = self.client.post(
            f'/api/doacoes/{doacao_id}/receber/',
            {'quantidade_recebida': 10},
        )
        self.assertEqual(res_rec_adm.status_code, status.HTTP_200_OK)
        self.assertEqual(res_rec_adm.data['status'], 'recebida')
        self.assertEqual(res_rec_adm.data['quantidade_recebida'], 10)
        self.assertIsNotNone(res_rec_adm.data['recebida_em'])

        # Não pode editar, cancelar nem receber novamente após recebida
        self.assertEqual(
            self.client.post(
                f'/api/doacoes/{doacao_id}/receber/',
                {'quantidade_recebida': 5},
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self._autenticar(self.doador1)
        self.assertEqual(
            self.client.patch(f'/api/doacoes/{doacao_id}/', {'quantidade': 12}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(f'/api/doacoes/{doacao_id}/cancelar/').status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Cancelamento válido pelo doador
        res_to_cancel = self.client.post('/api/doacoes/', {
            'campanha': self.campanha_ativa.id,
            'ponto': self.ponto_ativo.id,
            'descricao': 'Feijão para cancelar',
            'quantidade': 4,
            'data_prevista': (self.hoje + timedelta(days=1)).isoformat(),
        })
        cancel_id = res_to_cancel.data['id']
        res_cancel = self.client.post(f'/api/doacoes/{cancel_id}/cancelar/')
        self.assertEqual(res_cancel.status_code, status.HTTP_200_OK)
        self.assertEqual(res_cancel.data['status'], 'cancelada')

        # Resumo do doador ignora canceladas
        resumo = self.client.get('/api/doacoes/resumo/')
        self.assertEqual(resumo.status_code, status.HTTP_200_OK)
        self.assertEqual(resumo.data['campanhas_apoiadas'], 1)
        self.assertEqual(resumo.data['total_doacoes'], 1)
        self.assertEqual(resumo.data['total_recebidas'], 1)
        self.assertEqual(resumo.data['total_prometidas'], 0)
        self.assertEqual(resumo.data['por_categoria'][0]['recebido'], 10)

        # Filtro atrasada=true e busca por nome do doador (admin)
        Doacao.objects.create(
            doador=self.doador2,
            campanha=self.campanha_ativa,
            ponto=self.ponto_ativo,
            descricao='Atrasada',
            quantidade=3,
            data_prevista=self.hoje - timedelta(days=3),
            status=Doacao.Status.PROMETIDA,
        )
        self._autenticar(self.admin)
        atrasadas = self.client.get('/api/doacoes/?atrasada=true')
        self.assertEqual(atrasadas.status_code, status.HTTP_200_OK)
        self.assertEqual(atrasadas.data['count'], 1)
        self.assertTrue(atrasadas.data['results'][0]['atrasada'])

        busca_admin = self.client.get('/api/doacoes/?search=João')
        self.assertEqual(busca_admin.status_code, status.HTTP_200_OK)
        self.assertEqual(busca_admin.data['count'], 1)
        self.assertEqual(busca_admin.data['results'][0]['doador']['nome'], 'João Souza')

    def test_seed_dados_cria_estrutura_esperada(self):
        call_command('seed_dados', '--limpar', verbosity=0)

        self.assertEqual(PontoColeta.objects.count(), 4)
        self.assertEqual(Campanha.objects.count(), 6)

        campanhas = list(Campanha.objects.com_metricas())
        ativas = [c for c in campanhas if c.situacao == Campanha.Situacao.ATIVA]
        em_breve = [c for c in campanhas if c.situacao == Campanha.Situacao.EM_BREVE]
        encerradas = [c for c in campanhas if c.situacao == Campanha.Situacao.ENCERRADA]

        self.assertEqual(len(ativas), 3)
        self.assertEqual(len(em_breve), 1)
        self.assertEqual(len(encerradas), 2)
        self.assertTrue(any(c.percentual > 100 for c in ativas))

        statuses = set(Doacao.objects.values_list('status', flat=True))
        self.assertEqual(
            statuses,
            {Doacao.Status.PROMETIDA, Doacao.Status.RECEBIDA, Doacao.Status.CANCELADA},
        )
        self.assertTrue(Doacao.objects.filter(anonima=True).exists())
        self.assertTrue(Doacao.objects.com_atrasada().filter(atrasada=True).exists())
