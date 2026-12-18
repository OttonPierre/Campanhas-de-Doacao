import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Calendar, Edit3, MapPin, PackageCheck, XCircle } from 'lucide-react';
import { apiRequest } from '../services/api';
import { STATUS_DOACAO_LABELS, formatDate } from '../utils/formatters';
import { EmptyState, ErrorState, LoadingState, Pagination } from '../components/UIStates';

export default function MinhasDoacoesPage() {
  const [resumo, setResumo] = useState(null);
  const [doacoes, setDoacoes] = useState({ count: 0, results: [] });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [cancelingId, setCancelingId] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [resumoData, listaData] = await Promise.all([
        apiRequest('/doacoes/resumo/'),
        apiRequest(`/doacoes/?ordering=-data_prevista&page=${page}`),
      ]);
      setResumo(resumoData);
      setDoacoes(listaData || { count: 0, results: [] });
    } catch (err) {
      setError(err.message || 'Erro ao carregar suas doações.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCancelar = async (doacaoId) => {
    if (!window.confirm('Deseja realmente cancelar esta doação?')) return;
    setActionError('');
    setCancelingId(doacaoId);
    try {
      await apiRequest(`/doacoes/${doacaoId}/cancelar/`, { method: 'POST' });
      await fetchData();
    } catch (err) {
      setActionError(err.message || 'Não foi possível cancelar a doação.');
    } finally {
      setCancelingId(null);
    }
  };

  if (loading) return <LoadingState text="Carregando suas doações..." />;
  if (error) return <ErrorState message={error} onRetry={fetchData} />;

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
            <small>{resumo.total_doacoes} doações ativas/recebidas</small>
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

      {actionError && <div className="alert alert-error">{actionError}</div>}

      {doacoes.results.length === 0 ? (
        <EmptyState
          title="Você ainda não fez doações"
          description="Explore as campanhas ativas e registre sua primeira entrega."
          action={
            <Link to="/" className="btn btn-primary">
              Ver campanhas ativas
            </Link>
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
                      disabled={cancelingId === d.id}
                      onClick={() => handleCancelar(d.id)}
                    >
                      <XCircle size={15} />
                      {cancelingId === d.id ? 'Cancelando...' : 'Cancelar'}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>

          <Pagination count={doacoes.count} page={page} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
