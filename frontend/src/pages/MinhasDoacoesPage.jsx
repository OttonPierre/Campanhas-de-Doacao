import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Calendar, Edit3, MapPin, PackageCheck, XCircle } from 'lucide-react';
import { apiRequest, isAbortError } from '../services/api';
import { STATUS_DOACAO_LABELS, formatDate } from '../utils/formatters';
import {
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  StatusBanner,
} from '../components/UIStates';

const STATUS_FILTERS = [
  { id: 'todas', label: 'Todas' },
  { id: 'prometida', label: 'Prometidas' },
  { id: 'atrasada', label: 'Atrasadas' },
  { id: 'recebida', label: 'Recebidas' },
  { id: 'cancelada', label: 'Canceladas' },
];

export default function MinhasDoacoesPage() {
  const [resumo, setResumo] = useState(null);
  const [doacoes, setDoacoes] = useState({ count: 0, results: [] });
  const [filtro, setFiltro] = useState('todas');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: 'success', message: '' });
  const [cancelTarget, setCancelTarget] = useState(null);
  const [canceling, setCanceling] = useState(false);

  const fetchData = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        params.set('ordering', '-data_prevista');
        params.set('page', String(page));
        if (filtro === 'atrasada') {
          params.set('atrasada', 'true');
        } else if (filtro !== 'todas') {
          params.set('status', filtro);
        }

        const [resumoData, listaData] = await Promise.all([
          apiRequest('/doacoes/resumo/', { signal }),
          apiRequest(`/doacoes/?${params.toString()}`, { signal }),
        ]);
        setResumo(resumoData);
        setDoacoes(listaData || { count: 0, results: [] });
      } catch (err) {
        if (isAbortError(err)) return;
        if (err.status === 404 && page > 1) {
          setPage((p) => Math.max(1, p - 1));
          return;
        }
        setError(err.message || 'Erro ao carregar suas doações.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, filtro]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchData(controller.signal);
    return () => controller.abort();
  }, [fetchData]);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setFeedback({ type: 'success', message: '' });
    setCanceling(true);
    try {
      await apiRequest(`/doacoes/${cancelTarget.id}/cancelar/`, { method: 'POST' });
      setCancelTarget(null);
      setFeedback({ type: 'success', message: 'Doação cancelada com sucesso.' });
      await fetchData();
    } catch (err) {
      setCancelTarget(null);
      setFeedback({
        type: 'error',
        message: err.message || 'Não foi possível cancelar a doação.',
      });
    } finally {
      setCanceling(false);
    }
  };

  if (loading) return <LoadingState text="Carregando suas doações..." />;
  if (error) return <ErrorState message={error} onRetry={() => fetchData()} />;

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">Histórico solidário</span>
          <h1>Minhas doações</h1>
        </div>
        <Link to="/" className="btn btn-primary">
          Apoiar nova campanha
        </Link>
      </div>

      {resumo && (
        <div className="summary-grid">
          <div className="card stat-card">
            <span className="stat-label">Campanhas apoiadas</span>
            <strong className="stat-value">{resumo.campanhas_apoiadas}</strong>
            <small>
              {resumo.total_recebidas} recebidas • {resumo.total_prometidas} prometidas
            </small>
          </div>

          <div className="card stat-card stat-categories">
            <span className="stat-label">Total doado por categoria</span>
            {resumo.por_categoria?.length ? (
              <div className="cat-pills">
                {resumo.por_categoria.map((item) => (
                  <span key={item.categoria} className="cat-summary-chip">
                    <strong>{item.label}:</strong> {item.recebido} entregues
                    {item.prometido > 0 ? ` (+${item.prometido} prometidos)` : ''}
                  </span>
                ))}
              </div>
            ) : (
              <p className="muted-note">Nenhuma contribuição registrada ainda.</p>
            )}
          </div>
        </div>
      )}

      <div className="chip-filter-bar" role="group" aria-label="Filtrar doações por status">
        {STATUS_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`filter-chip ${filtro === item.id ? 'active' : ''}`}
            onClick={() => {
              setFiltro(item.id);
              setPage(1);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <StatusBanner
        type={feedback.type}
        message={feedback.message}
        onClose={() => setFeedback({ type: 'success', message: '' })}
      />

      {doacoes.results.length === 0 ? (
        <EmptyState
          title={
            filtro === 'todas'
              ? 'Você ainda não fez doações'
              : 'Nenhuma doação encontrada neste filtro'
          }
          description={
            filtro === 'todas'
              ? 'Explore as campanhas ativas e registre sua primeira entrega.'
              : 'Tente visualizar todas as suas doações.'
          }
          action={
            filtro === 'todas' ? (
              <Link to="/" className="btn btn-primary">
                Ver campanhas ativas
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setFiltro('todas');
                  setPage(1);
                }}
              >
                Ver todas
              </button>
            )
          }
        />
      ) : (
        <>
          <div className="donations-list">
            {doacoes.results.map((d) => (
              <article
                key={d.id}
                className={`card donation-card ${d.atrasada ? 'donation-overdue' : ''}`}
              >
                <div className="donation-main">
                  <div className="badge-row">
                    <span className={`status-pill status-${d.status}`}>
                      {STATUS_DOACAO_LABELS[d.status] || d.status}
                    </span>
                    {d.atrasada && (
                      <span className="status-pill status-atrasada">
                        <AlertTriangle size={13} />
                        Atrasada
                      </span>
                    )}
                    {d.anonima && <span className="status-pill">Anônima</span>}
                  </div>

                  <h2>
                    <Link to={`/campanhas/${d.campanha}`}>
                      {d.campanha_detalhes?.titulo || `Campanha #${d.campanha}`}
                    </Link>
                  </h2>

                  <p className="donation-desc">
                    {d.descricao} —{' '}
                    <strong>
                      {d.quantidade} {d.campanha_detalhes?.unidade}
                    </strong>
                    {d.status === 'recebida' && d.quantidade_recebida != null && (
                      <span className="received-note">
                        {' '}
                        <PackageCheck size={14} />
                        Recebido: {d.quantidade_recebida} {d.campanha_detalhes?.unidade}
                      </span>
                    )}
                  </p>

                  <div className="donation-meta">
                    <span>
                      <MapPin size={14} />
                      {d.ponto_detalhes?.nome}
                    </span>
                    <span>
                      <Calendar size={14} />
                      Prevista para {formatDate(d.data_prevista)}
                    </span>
                  </div>
                </div>

                {d.status === 'prometida' && (
                  <div className="donation-actions">
                    <Link to={`/doacoes/${d.id}/editar`} className="btn btn-outline btn-sm">
                      <Edit3 size={15} />
                      Editar
                    </Link>
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-sm"
                      onClick={() => setCancelTarget(d)}
                    >
                      <XCircle size={15} />
                      Cancelar
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>

          <Pagination count={doacoes.count} page={page} onPageChange={setPage} />
        </>
      )}

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancelar doação"
        message={
          cancelTarget
            ? `Tem certeza que deseja cancelar a doação "${cancelTarget.descricao}"? Essa ação não pode ser desfeita.`
            : ''
        }
        confirmLabel="Sim, cancelar"
        danger
        loading={canceling}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />
    </section>
  );
}
