import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, PackageCheck, Search, X } from 'lucide-react';
import {
  apiRequest,
  extractFieldErrors,
  fetchAllPages,
  isAbortError,
} from '../../services/api';
import { formatDate } from '../../utils/formatters';
import {
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  StatusBanner,
} from '../../components/UIStates';

export default function AdminRecebimentosPage() {
  const [pontos, setPontos] = useState([]);
  const [pontoFiltro, setPontoFiltro] = useState('');
  const [dataFiltro, setDataFiltro] = useState('');
  const [somenteAtrasadas, setSomenteAtrasadas] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState({ count: 0, results: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: 'success', message: '' });

  const [receivingId, setReceivingId] = useState(null);
  const [qtdRecebida, setQtdRecebida] = useState('');
  const [receiveFieldError, setReceiveFieldError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchAllPages('/pontos/', { signal: controller.signal })
      .then(setPontos)
      .catch((err) => {
        if (!isAbortError(err)) {
          setPontos([]);
        }
      });
    return () => controller.abort();
  }, []);

  const fetchRecebimentos = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        params.set('status', 'prometida');
        params.set('page', String(page));
        if (pontoFiltro) params.set('ponto', pontoFiltro);
        if (dataFiltro) params.set('data_prevista', dataFiltro);
        if (somenteAtrasadas) params.set('atrasada', 'true');
        if (search.trim()) params.set('search', search.trim());

        const res = await apiRequest(`/doacoes/?${params.toString()}`, { signal });
        setData(res || { count: 0, results: [] });
      } catch (err) {
        if (isAbortError(err)) return;
        if (err.status === 404 && page > 1) {
          setPage((p) => Math.max(1, p - 1));
          return;
        }
        setError(err.message || 'Erro ao carregar recebimentos previstos.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [pontoFiltro, dataFiltro, somenteAtrasadas, search, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchRecebimentos(controller.signal);
    return () => controller.abort();
  }, [fetchRecebimentos]);

  const openReceive = (doacao) => {
    setReceivingId(doacao.id);
    setQtdRecebida(String(doacao.quantidade));
    setReceiveFieldError('');
    setFeedback({ type: 'success', message: '' });
  };

  const confirmReceive = async (e, doacao) => {
    e.preventDefault();
    setReceiveFieldError('');
    setFeedback({ type: 'success', message: '' });

    if (qtdRecebida === '' || Number(qtdRecebida) < 1 || !Number.isInteger(Number(qtdRecebida))) {
      setReceiveFieldError('Informe um número inteiro de pelo menos 1.');
      return;
    }

    setBusyId(doacao.id);
    try {
      await apiRequest(`/doacoes/${doacao.id}/receber/`, {
        method: 'POST',
        body: { quantidade_recebida: Number(qtdRecebida) },
      });
      setReceivingId(null);
      setFeedback({
        type: 'success',
        message: `Recebimento de ${qtdRecebida} ${doacao.campanha_detalhes?.unidade || 'un.'} confirmado!`,
      });
      if (data.results.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await fetchRecebimentos();
      }
    } catch (err) {
      const parsed = extractFieldErrors(err);
      if (parsed.fields?.quantidade_recebida) {
        setReceiveFieldError(parsed.fields.quantidade_recebida);
      } else {
        setFeedback({ type: 'error', message: parsed.general || err.message });
      }
    } finally {
      setBusyId(null);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setFeedback({ type: 'success', message: '' });
    setCanceling(true);
    try {
      await apiRequest(`/doacoes/${cancelTarget.id}/cancelar/`, { method: 'POST' });
      setCancelTarget(null);
      setFeedback({ type: 'success', message: 'Doação cancelada com sucesso.' });
      if (data.results.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await fetchRecebimentos();
      }
    } catch (err) {
      setCancelTarget(null);
      setFeedback({ type: 'error', message: err.message || 'Não foi possível cancelar.' });
    } finally {
      setCanceling(false);
    }
  };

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

  const hasFilters = Boolean(pontoFiltro || dataFiltro || somenteAtrasadas || search);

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
                onChange={(e) => handleSearchChange(e.target.value)}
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
                  {!pt.ativo ? ' (Inativo)' : ''}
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

            <button
              type="button"
              className={`filter-chip ${somenteAtrasadas ? 'active chip-danger' : ''}`}
              aria-pressed={somenteAtrasadas}
              onClick={() => {
                setSomenteAtrasadas((prev) => !prev);
                setPage(1);
              }}
            >
              <AlertTriangle size={14} />
              Somente atrasadas
            </button>

            {hasFilters && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setPontoFiltro('');
                  setDataFiltro('');
                  setSomenteAtrasadas(false);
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

      <StatusBanner
        type={feedback.type}
        message={feedback.message}
        onClose={() => setFeedback({ type: 'success', message: '' })}
      />

      {loading ? (
        <LoadingState text="Carregando entregas pendentes..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchRecebimentos()} />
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
                        onSubmit={(e) => confirmReceive(e, d)}
                        className="receive-inline-form"
                        noValidate
                      >
                        <div className="field-inline">
                          <label htmlFor={`qtd-${d.id}`}>
                            Quantidade recebida ({d.campanha_detalhes?.unidade}):
                          </label>
                          <input
                            id={`qtd-${d.id}`}
                            type="number"
                            min="1"
                            step="1"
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
                        onClick={() => setCancelTarget(d)}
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

      <ConfirmModal
        open={Boolean(cancelTarget)}
        title="Cancelar entrega prometida"
        message={
          cancelTarget
            ? `Deseja cancelar a doação de ${cancelTarget.doador?.nome} ("${cancelTarget.descricao}")?`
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
