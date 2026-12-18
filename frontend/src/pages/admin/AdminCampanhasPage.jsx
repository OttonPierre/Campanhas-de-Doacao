import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Edit3, ExternalLink, Plus, Search } from 'lucide-react';
import { apiRequest, isAbortError } from '../../services/api';
import { SITUACAO_LABELS, formatDate } from '../../utils/formatters';
import { EmptyState, ErrorState, LoadingState, Pagination } from '../../components/UIStates';

const SITUACAO_TABS = [
  { id: '', label: 'Todas' },
  { id: 'ativa', label: 'Ativas' },
  { id: 'em_breve', label: 'Em breve' },
  { id: 'encerrada', label: 'Encerradas' },
];

export default function AdminCampanhasPage() {
  const navigate = useNavigate();
  const [data, setData] = useState({ count: 0, results: [] });
  const [situacao, setSituacao] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchCampanhas = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        if (situacao) params.set('situacao', situacao);
        if (search.trim()) params.set('search', search.trim());

        const res = await apiRequest(`/campanhas/?${params.toString()}`, { signal });
        setData(res || { count: 0, results: [] });
      } catch (err) {
        if (isAbortError(err)) return;
        setError(err.message || 'Erro ao carregar campanhas.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, situacao, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchCampanhas(controller.signal);
    return () => controller.abort();
  }, [fetchCampanhas]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  const handleSearchChange = (value) => {
    setSearchInput(value);
    if (value === '' && search !== '') {
      setPage(1);
      setSearch('');
    }
  };

  const isFiltered = Boolean(situacao || search);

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

      <div className="toolbar-card">
        <div className="filters-row">
          <div className="tabs" role="tablist" aria-label="Filtrar por situação">
            {SITUACAO_TABS.map((t) => (
              <button
                key={t.id || 'todas'}
                type="button"
                role="tab"
                aria-selected={situacao === t.id}
                className={`tab-btn ${situacao === t.id ? 'active' : ''}`}
                onClick={() => {
                  setSituacao(t.id);
                  setPage(1);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="search-form">
            <div className="input-with-icon">
              <Search size={17} />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Buscar campanha..."
                aria-label="Buscar campanha"
              />
            </div>
            <button type="submit" className="btn btn-outline">
              Buscar
            </button>
          </form>
        </div>
      </div>

      {loading ? (
        <LoadingState text="Carregando campanhas..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchCampanhas()} />
      ) : data.results.length === 0 ? (
        <EmptyState
          title={isFiltered ? 'Nenhuma campanha encontrada' : 'Cadastre a primeira campanha'}
          description={
            isFiltered
              ? 'Tente limpar os filtros ou buscar outro termo.'
              : 'Crie uma campanha para começar a receber doações.'
          }
          action={
            isFiltered ? (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSituacao('');
                  setSearch('');
                  setSearchInput('');
                  setPage(1);
                }}
              >
                Limpar filtros
              </button>
            ) : (
              <Link to="/admin/campanhas/nova" className="btn btn-primary">
                <Plus size={17} />
                Nova campanha
              </Link>
            )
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
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((camp) => (
                    <tr
                      key={camp.id}
                      className="clickable-row"
                      tabIndex={0}
                      onClick={() => navigate(`/admin/campanhas/${camp.id}/editar`)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/admin/campanhas/${camp.id}/editar`);
                        }
                      }}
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
                      <td>
                        <div className="table-actions" onClick={(e) => e.stopPropagation()}>
                          <Link
                            to={`/admin/campanhas/${camp.id}/editar`}
                            className="btn btn-outline btn-sm"
                          >
                            <Edit3 size={14} />
                            Editar
                          </Link>
                          <Link
                            to={`/campanhas/${camp.id}`}
                            className="btn btn-secondary btn-sm"
                            title="Ver página pública"
                            aria-label={`Ver página pública de ${camp.titulo}`}
                          >
                            <ExternalLink size={14} />
                          </Link>
                        </div>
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
