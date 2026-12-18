import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { SITUACAO_LABELS, formatDate } from '../../utils/formatters';
import { EmptyState, ErrorState, LoadingState, Pagination } from '../../components/UIStates';

export default function AdminCampanhasPage() {
  const navigate = useNavigate();
  const [data, setData] = useState({ count: 0, results: [] });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchCampanhas = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest(`/campanhas/?page=${page}`);
      setData(res || { count: 0, results: [] });
    } catch (err) {
      setError(err.message || 'Erro ao carregar campanhas.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchCampanhas();
  }, [fetchCampanhas]);

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">Administração</span>
          <h1>Campanhas</h1>
        </div>
        <Link to="/admin/campanhas/nova" className="btn btn-primary">
          <Plus size={17} />
          Nova campanha
        </Link>
      </div>

      {loading ? (
        <LoadingState text="Carregando campanhas..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchCampanhas} />
      ) : data.results.length === 0 ? (
        <EmptyState
          title="Cadastre a primeira campanha"
          description="Crie uma campanha para começar a receber doações."
          action={
            <Link to="/admin/campanhas/nova" className="btn btn-primary">
              <Plus size={17} />
              Nova campanha
            </Link>
          }
        />
      ) : (
        <>
          <div className="card table-card">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Título</th>
                    <th>Situação</th>
                    <th>Período</th>
                    <th>Meta</th>
                    <th>Arrecadado</th>
                    <th>Prometido</th>
                    <th>Percentual</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((camp) => (
                    <tr
                      key={camp.id}
                      className="clickable-row"
                      onClick={() => navigate(`/admin/campanhas/${camp.id}/editar`)}
                    >
                      <td>
                        <strong>{camp.titulo}</strong>
                      </td>
                      <td>
                        <span className={`status-pill status-${camp.situacao}`}>
                          {SITUACAO_LABELS[camp.situacao] || camp.situacao}
                        </span>
                      </td>
                      <td>
                        {formatDate(camp.inicio)} — {formatDate(camp.fim)}
                      </td>
                      <td>
                        {camp.meta} {camp.unidade}
                      </td>
                      <td>
                        {camp.arrecadado} {camp.unidade}
                      </td>
                      <td>
                        {camp.prometido} {camp.unidade}
                      </td>
                      <td>
                        <strong>{Number(camp.percentual).toFixed(1)}%</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <Pagination count={data.count} page={page} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
