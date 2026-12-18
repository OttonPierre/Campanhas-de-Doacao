import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, PackageCheck, Search, X } from 'lucide-react';
import { apiRequest, extractFieldErrors, fetchAllPages } from '../../services/api';
import { formatDate } from '../../utils/formatters';
import { EmptyState, ErrorState, LoadingState, Pagination } from '../../components/UIStates';

export default function AdminRecebimentosPage() {
  const [pontos, setPontos] = useState([]);
  const [pontoFiltro, setPontoFiltro] = useState('');
  const [dataFiltro, setDataFiltro] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState({ count: 0, results: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [receivingId, setReceivingId] = useState(null);
  const [qtdRecebida, setQtdRecebida] = useState('');
  const [receiveFieldError, setReceiveFieldError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    fetchAllPages('/pontos/')
      .then(setPontos)
      .catch(() => {});
  }, []);

  const fetchRecebimentos = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('status', 'prometida');
      params.set('page', String(page));
      if (pontoFiltro) params.set('ponto', pontoFiltro);
      if (dataFiltro) params.set('data_prevista', dataFiltro);
      if (search.trim()) params.set('search', search.trim());

      const res = await apiRequest(`/doacoes/?${params.toString()}`);
      setData(res || { count: 0, results: [] });
    } catch (err) {
      setError(err.message || 'Erro ao carregar recebimentos previstos.');
    } finally {
      setLoading(false);
    }
  }, [pontoFiltro, dataFiltro, search, page]);

  useEffect(() => {
    fetchRecebimentos();
  }, [fetchRecebimentos]);

  const openReceive = (doacao) => {
    setReceivingId(doacao.id);
    setQtdRecebida(String(doacao.quantidade));
    setReceiveFieldError('');
    setActionError('');
  };

  const confirmReceive = async (e, doacaoId) => {
    e.preventDefault();
    setReceiveFieldError('');
    setActionError('');
    setBusyId(doacaoId);

    try {
      await apiRequest(`/doacoes/${doacaoId}/receber/`, {
        method: 'POST',
        body: { quantidade_recebida: Number(qtdRecebida) },
      });
      setReceivingId(null);
      await fetchRecebimentos();
    } catch (err) {
      const parsed = extractFieldErrors(err);
      if (parsed.fields?.quantidade_recebida) {
        setReceiveFieldError(parsed.fields.quantidade_recebida);
      } else {
        setActionError(parsed.general || err.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelar = async (doacaoId) => {
    if (!window.confirm('Confirmar cancelamento desta doação prometida?')) return;
    setActionError('');
    setBusyId(doacaoId);
    try {
      await apiRequest(`/doacoes/${doacaoId}/cancelar/`, { method: 'POST' });
      await fetchRecebimentos();
    } catch (err) {
      setActionError(err.message || 'Não foi possível cancelar.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">Administração</span>
          <h1>Recebimentos previstos</h1>
          <p>Confirme entregas nos pontos de coleta. Doações atrasadas aparecem no topo.</p>
        </div>
      </div>

      <div className="toolbar-card">
        <div className="filters-row">
          <form onSubmit={handleSearchSubmit} className="search-form">
            <div className="input-with-icon">
              <Search size={17} />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar pelo nome do doador..."
                aria-label="Buscar por doador"
              />
            </div>
            <button type="submit" className="btn btn-outline">
              Buscar
            </button>
          </form>

          <div className="selects-group">
            <select
              value={pontoFiltro}
              onChange={(e) => {
                setPontoFiltro(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por ponto"
            >
              <option value="">Todos os pontos</option>
              {pontos.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.nome}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dataFiltro}
              onChange={(e) => {
                setDataFiltro(e.target.value);
                setPage(1);
              }}
              aria-label="Filtrar por dia"
            />

            {(pontoFiltro || dataFiltro || search) && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setPontoFiltro('');
                  setDataFiltro('');
                  setSearch('');
                  setSearchInput('');
                  setPage(1);
                }}
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      </div>

      {actionError && <div className="alert alert-error">{actionError}</div>}

      {loading ? (
        <LoadingState text="Carregando entregas pendentes..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchRecebimentos} />
      ) : data.results.length === 0 ? (
        <EmptyState
          title="Nenhuma entrega prevista"
          description="Não há doações aguardando recebimento para os filtros selecionados."
        />
      ) : (
        <>
          <div className="donations-list">
            {data.results.map((d) => {
              const isReceiving = receivingId === d.id;
              return (
                <article
                  key={d.id}
                  className={`card donation-card ${d.atrasada ? 'donation-overdue' : ''}`}
                >
                  <div className="donation-main">
                    <div className="badge-row">
                      <span className="status-pill status-prometida">Prometida</span>
                      {d.atrasada && (
                        <span className="status-pill status-atrasada">
                          <AlertTriangle size={13} />
                          Atrasada
                        </span>
                      )}
                    </div>

                    <h2>
                      {d.doador?.nome} <span className="donor-email">({d.doador?.email})</span>
                    </h2>

                    <p className="donation-desc">
                      <strong>{d.campanha_detalhes?.titulo}</strong>: {d.descricao} —{' '}
                      <strong>
                        {d.quantidade} {d.campanha_detalhes?.unidade}
                      </strong>
                    </p>

                    <div className="donation-meta">
                      <span>Ponto: {d.ponto_detalhes?.nome}</span>
                      <span>Data prevista: {formatDate(d.data_prevista)}</span>
                    </div>

                    {isReceiving && (
                      <form
                        onSubmit={(e) => confirmReceive(e, d.id)}
                        className="receive-inline-form"
                      >
                        <div className="field-inline">
                          <label htmlFor={`qtd-${d.id}`}>
                            Quantidade recebida ({d.campanha_detalhes?.unidade}):
                          </label>
                          <input
                            id={`qtd-${d.id}`}
                            type="number"
                            min="1"
                            value={qtdRecebida}
                            onChange={(e) => setQtdRecebida(e.target.value)}
                            required
                          />
                        </div>
                        {receiveFieldError && (
                          <span className="field-error">{receiveFieldError}</span>
                        )}
                        <div className="inline-btns">
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={busyId === d.id}
                          >
                            <Check size={15} />
                            {busyId === d.id ? 'Confirmando...' : 'Confirmar entrega'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setReceivingId(null)}
                          >
                            Fechar
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {!isReceiving && (
                    <div className="donation-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => openReceive(d)}
                      >
                        <PackageCheck size={15} />
                        Recebida
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        disabled={busyId === d.id}
                        onClick={() => handleCancelar(d.id)}
                      >
                        <X size={15} />
                        Cancelar
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <Pagination count={data.count} page={page} onPageChange={setPage} />
        </>
      )}
    </section>
  );
}
