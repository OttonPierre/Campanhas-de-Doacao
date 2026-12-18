import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  HeartHandshake,
  MapPin,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest, isAbortError } from '../services/api';
import {
  CATEGORIA_LABELS,
  SITUACAO_LABELS,
  formatDate,
  formatDateTime,
  getDaysRemainingText,
  getGoogleMapsUrl,
} from '../utils/formatters';
import {
  ErrorState,
  LoadingState,
  ProgressBar,
  ProgressChart,
} from '../components/UIStates';

export default function CampanhaDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [campanha, setCampanha] = useState(null);
  const [progresso, setProgresso] = useState([]);
  const [mural, setMural] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDetail = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const [campData, progData, muralData] = await Promise.all([
          apiRequest(`/campanhas/${id}/`, { auth: false, signal }),
          apiRequest(`/campanhas/${id}/progresso/`, { auth: false, signal }),
          apiRequest(`/campanhas/${id}/mural/`, { auth: false, signal }),
        ]);
        setCampanha(campData);
        setProgresso(Array.isArray(progData) ? progData : []);
        setMural(Array.isArray(muralData) ? muralData : []);
      } catch (err) {
        if (isAbortError(err)) return;
        if (err.status === 404) {
          setError('Não encontrado.');
        } else {
          setError(err.message || 'Erro ao carregar detalhes da campanha.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchDetail(controller.signal);
    return () => controller.abort();
  }, [fetchDetail]);

  if (loading) return <LoadingState text="Carregando campanha..." />;

  if (error) {
    return (
      <section className="page-stack">
        <ErrorState
          message={error}
          onRetry={error === 'Não encontrado.' ? undefined : () => fetchDetail()}
        />
        <div className="center-actions">
          <button type="button" className="btn btn-outline" onClick={() => navigate('/')}>
            Voltar para campanhas
          </button>
        </div>
      </section>
    );
  }

  if (!campanha) return null;

  const isAtiva = campanha.situacao === 'ativa';
  const pontosAtivos = (campanha.pontos || []).filter((p) => p.ativo);

  return (
    <section className="page-stack">
      <div className="back-row">
        <Link to="/" className="back-link">
          <ArrowLeft size={16} />
          Voltar às campanhas
        </Link>
      </div>

      <div className="detail-hero card">
        <div className="detail-image-wrap">
          <img src={campanha.imagem} alt={campanha.titulo} />
        </div>

        <div className="detail-info">
          <div className="badge-row">
            <span className={`category-chip cat-${campanha.categoria}`}>
              {CATEGORIA_LABELS[campanha.categoria] || campanha.categoria}
            </span>
            <span className={`status-pill status-${campanha.situacao}`}>
              {SITUACAO_LABELS[campanha.situacao] || campanha.situacao}
            </span>
            {campanha.percentual >= 100 && (
              <span className="status-pill status-recebida">
                <Sparkles size={13} />
                Meta superada!
              </span>
            )}
          </div>

          <h1>{campanha.titulo}</h1>
          <p className="detail-description">{campanha.descricao}</p>

          <div className="detail-dates">
            <span>
              <Calendar size={16} />
              Período: {formatDate(campanha.inicio)} até {formatDate(campanha.fim)}
            </span>
            <span className="days-highlight">{getDaysRemainingText(campanha)}</span>
          </div>

          <div className="detail-progress-card">
            <div className="detail-progress-head">
              <span>
                Meta: <strong>{campanha.meta} {campanha.unidade}</strong>
              </span>
              <strong className="percent-large">{Number(campanha.percentual).toFixed(1)}%</strong>
            </div>
            <ProgressBar
              arrecadado={campanha.arrecadado}
              prometido={campanha.prometido}
              meta={campanha.meta}
              unidade={campanha.unidade}
            />
          </div>

          <div className="detail-cta-row">
            {isAtiva ? (
              pontosAtivos.length === 0 ? (
                <div className="status-notice">
                  Esta campanha não possui pontos de coleta ativos no momento.
                </div>
              ) : isAuthenticated ? (
                <Link to={`/campanhas/${campanha.id}/doar`} className="btn btn-primary btn-lg">
                  <HeartHandshake size={18} />
                  Quero doar
                </Link>
              ) : (
                <Link
                  to="/entrar"
                  state={{ from: { pathname: `/campanhas/${campanha.id}/doar` } }}
                  className="btn btn-primary btn-lg"
                >
                  Entre para doar
                </Link>
              )
            ) : (
              <div className="status-notice">
                {campanha.situacao === 'em_breve'
                  ? `As doações abrem em ${formatDate(campanha.inicio)}.`
                  : `Campanha encerrada em ${formatDate(campanha.fim)}.`}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="detail-grid">
        <div className="card">
          <div className="section-title">
            <TrendingUp size={20} />
            <h2>Arrecadação ao longo do tempo</h2>
          </div>
          <ProgressChart data={progresso} meta={campanha.meta} unidade={campanha.unidade} />
        </div>

        <div className="card">
          <div className="section-title">
            <MapPin size={20} />
            <h2>Pontos de coleta desta campanha</h2>
          </div>

          {pontosAtivos.length > 0 ? (
            <ul className="points-list">
              {pontosAtivos.map((ponto) => (
                <li key={ponto.id} className="point-item">
                  <strong>{ponto.nome}</strong>
                  <a
                    href={getGoogleMapsUrl(ponto.endereco)}
                    target="_blank"
                    rel="noreferrer"
                    className="map-link"
                  >
                    {ponto.endereco}
                    <ExternalLink size={13} />
                  </a>
                  <span className="point-hours">
                    <Clock size={14} />
                    {ponto.horario}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-note">Nenhum ponto de coleta ativo vinculado.</p>
          )}
        </div>
      </div>

      <div className="card">
        <div className="section-title">
          <HeartHandshake size={20} />
          <h2>Mural das últimas doações</h2>
        </div>

        {mural.length === 0 ? (
          <p className="muted-note">Seja o primeiro a doar</p>
        ) : (
          <div className="mural-grid">
            {mural.map((item) => (
              <div key={item.id} className="mural-item">
                <div className="mural-avatar">
                  {item.doador?.slice(0, 1).toUpperCase() || 'A'}
                </div>
                <div className="mural-body">
                  <strong>{item.doador}</strong>
                  <span>
                    doou <strong>{item.quantidade} {item.unidade}</strong>
                  </span>
                  <small>{formatDateTime(item.data)}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
