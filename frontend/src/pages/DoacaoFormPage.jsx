import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  HeartHandshake,
  MapPin,
} from 'lucide-react';
import { apiRequest, extractFieldErrors, isAbortError } from '../services/api';
import { formatDate, getGoogleMapsUrl, getTodayISO } from '../utils/formatters';
import { ErrorState, LoadingState } from '../components/UIStates';

export default function DoacaoFormPage() {
  const { id, doacaoId } = useParams();
  const isEdit = Boolean(doacaoId);
  const navigate = useNavigate();

  const [campanha, setCampanha] = useState(null);
  const [descricao, setDescricao] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [ponto, setPonto] = useState('');
  const [dataPrevista, setDataPrevista] = useState(getTodayISO());
  const [anonima, setAnonima] = useState(false);
  const [pontoOriginalInativo, setPontoOriginalInativo] = useState(false);
  const [eraAtrasada, setEraAtrasada] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [completedDonation, setCompletedDonation] = useState(null);

  const loadData = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      setPontoOriginalInativo(false);
      setEraAtrasada(false);

      try {
        if (isEdit) {
          const doacao = await apiRequest(`/doacoes/${doacaoId}/`, { signal });
          if (doacao.status !== 'prometida') {
            setLoadError('Esta doação não pode mais ser editada pois não está com status prometida.');
            setLoading(false);
            return;
          }
          const camp = await apiRequest(`/campanhas/${doacao.campanha}/`, {
            auth: false,
            signal,
          });
          setCampanha(camp);
          setDescricao(doacao.descricao || '');
          setQuantidade(String(doacao.quantidade || 1));
          setAnonima(Boolean(doacao.anonima));

          const hoje = getTodayISO();
          if (doacao.data_prevista && doacao.data_prevista < hoje) {
            setEraAtrasada(true);
            setDataPrevista(hoje <= camp.fim ? hoje : camp.fim);
          } else {
            setDataPrevista(doacao.data_prevista || hoje);
          }

          const pontosAtivos = (camp.pontos || []).filter((p) => p.ativo);
          const pontoAindaAtivo = pontosAtivos.some((p) => p.id === doacao.ponto);
          if (pontoAindaAtivo) {
            setPonto(String(doacao.ponto));
          } else {
            setPontoOriginalInativo(true);
            setPonto(pontosAtivos[0] ? String(pontosAtivos[0].id) : '');
          }
        } else {
          const camp = await apiRequest(`/campanhas/${id}/`, { auth: false, signal });
          setCampanha(camp);
          const pontosAtivos = (camp.pontos || []).filter((p) => p.ativo);
          if (pontosAtivos.length > 0) {
            setPonto(String(pontosAtivos[0].id));
          }
        }
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          err.status === 404 ? 'Não encontrado.' : err.message || 'Erro ao carregar dados.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [id, doacaoId, isEdit]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');

    const clientErrors = {};
    if (!descricao.trim()) {
      clientErrors.descricao = 'Descreva o que você vai doar.';
    }
    if (!quantidade || Number(quantidade) < 1) {
      clientErrors.quantidade = 'Informe uma quantidade de pelo menos 1.';
    }
    if (!ponto) {
      clientErrors.ponto = 'Selecione um ponto de coleta.';
    }
    if (!dataPrevista) {
      clientErrors.data_prevista = 'Informe a data prevista para entrega.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ponto: Number(ponto),
        descricao: descricao.trim(),
        quantidade: Number(quantidade),
        data_prevista: dataPrevista,
        anonima,
      };
      if (!isEdit) {
        payload.campanha = Number(id);
      }

      const result = await apiRequest(isEdit ? `/doacoes/${doacaoId}/` : '/doacoes/', {
        method: isEdit ? 'PATCH' : 'POST',
        body: payload,
      });
      setCompletedDonation(result);
    } catch (err) {
      const parsed = extractFieldErrors(err);
      setFieldErrors(parsed.fields || {});
      setGeneralError(parsed.general || '');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState text="Carregando formulário de doação..." />;

  if (loadError) {
    return (
      <section className="narrow-section">
        <ErrorState
          message={loadError}
          onRetry={loadError === 'Não encontrado.' ? undefined : () => loadData()}
        />
        <div className="center-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate(isEdit ? '/minhas-doacoes' : '/')}
          >
            Voltar
          </button>
        </div>
      </section>
    );
  }

  if (completedDonation) {
    const pt = completedDonation.ponto_detalhes;
    return (
      <section className="narrow-section">
        <div className="card confirmation-card">
          <div className="confirmation-icon">
            <CheckCircle2 size={36} />
          </div>
          <h1>{isEdit ? 'Doação atualizada!' : 'Doação registrada com sucesso!'}</h1>
          <p>
            Entregue sua doação até{' '}
            <strong>{formatDate(completedDonation.data_prevista)}</strong> no ponto de coleta
            escolhido:
          </p>

          {pt && (
            <div className="delivery-box">
              <h3>
                <MapPin size={18} />
                {pt.nome}
              </h3>
              <p>{pt.endereco}</p>
              <p className="point-hours">
                <Clock size={15} />
                {pt.horario}
              </p>
              <a
                href={getGoogleMapsUrl(pt.endereco)}
                target="_blank"
                rel="noreferrer"
                className="map-link"
              >
                Abrir localização no mapa
                <ExternalLink size={14} />
              </a>
            </div>
          )}

          <div className="form-actions">
            <Link to="/minhas-doacoes" className="btn btn-primary">
              Ver minhas doações
            </Link>
            <Link to={`/campanhas/${campanha.id}`} className="btn btn-outline">
              Voltar à campanha
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const pontosDisponiveis = (campanha?.pontos || []).filter((p) => p.ativo);
  const campanhaAtiva = campanha?.situacao === 'ativa';

  return (
    <section className="narrow-section">
      <div className="back-row">
        <Link
          to={isEdit ? '/minhas-doacoes' : `/campanhas/${campanha.id}`}
          className="back-link"
        >
          <ArrowLeft size={16} />
          Voltar
        </Link>
      </div>

      <div className="card campaign-summary-strip">
        <img src={campanha.imagem} alt={campanha.titulo} />
        <div>
          <span className="eyebrow">{isEdit ? 'Editando doação para' : 'Doando para'}</span>
          <h2>{campanha.titulo}</h2>
          <p>
            Meta: {campanha.meta} {campanha.unidade} • Encerra em {formatDate(campanha.fim)}
          </p>
        </div>
      </div>

      {!campanhaAtiva ? (
        <div className="card">
          <div className="alert alert-error">
            {campanha.situacao === 'em_breve'
              ? `Esta campanha ainda não começou (início em ${formatDate(campanha.inicio)}). Só é possível registrar doações para campanhas ativas.`
              : `Esta campanha foi encerrada em ${formatDate(campanha.fim)} e não aceita mais alterações ou novas doações.`}
          </div>
          <div className="form-actions">
            <Link to={`/campanhas/${campanha.id}`} className="btn btn-outline">
              Voltar à campanha
            </Link>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="card-header-inline">
            <HeartHandshake size={20} />
            <h1>{isEdit ? 'Editar doação' : 'Nova doação'}</h1>
          </div>

          {generalError && <div className="alert alert-error">{generalError}</div>}
          {fieldErrors.campanha && <div className="alert alert-error">{fieldErrors.campanha}</div>}
          {eraAtrasada && (
            <div className="alert alert-warning">
              <AlertTriangle size={16} />
              <span>
                A data prevista anterior já passou. Escolha uma nova data entre hoje e{' '}
                <strong>{formatDate(campanha.fim)}</strong>.
              </span>
            </div>
          )}
          {pontoOriginalInativo && (
            <div className="alert alert-warning">
              <AlertTriangle size={16} />
              <span>
                O ponto de coleta escolhido anteriormente foi desativado. Selecione outro ponto
                ativo para continuar.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            <div className="field">
              <label htmlFor="descricao">O que você vai doar?</label>
              <input
                id="descricao"
                type="text"
                maxLength={200}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex.: 5 kg de arroz e 2 kg de feijão"
                required
              />
              {fieldErrors.descricao && (
                <span className="field-error">{fieldErrors.descricao}</span>
              )}
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="quantidade">Quantidade ({campanha.unidade})</label>
                <input
                  id="quantidade"
                  type="number"
                  min="1"
                  step="1"
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  required
                />
                {fieldErrors.quantidade && (
                  <span className="field-error">{fieldErrors.quantidade}</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="data_prevista">Data prevista para entrega</label>
                <input
                  id="data_prevista"
                  type="date"
                  min={getTodayISO()}
                  max={campanha.fim}
                  value={dataPrevista}
                  onChange={(e) => setDataPrevista(e.target.value)}
                  required
                />
                {fieldErrors.data_prevista && (
                  <span className="field-error">{fieldErrors.data_prevista}</span>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="ponto">Ponto de coleta</label>
              <select
                id="ponto"
                value={ponto}
                onChange={(e) => setPonto(e.target.value)}
                disabled={pontosDisponiveis.length === 0}
                required
              >
                <option value="">
                  {pontosDisponiveis.length === 0
                    ? 'Nenhum ponto ativo disponível'
                    : 'Selecione um ponto de coleta'}
                </option>
                {pontosDisponiveis.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.nome} — {pt.horario}
                  </option>
                ))}
              </select>
              {fieldErrors.ponto && <span className="field-error">{fieldErrors.ponto}</span>}
            </div>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={anonima}
                onChange={(e) => setAnonima(e.target.checked)}
              />
              <span>Doação anônima (meu nome não aparecerá no mural público)</span>
            </label>

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting || pontosDisponiveis.length === 0}
            >
              {submitting ? 'Confirmando...' : 'Confirmar doação'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
