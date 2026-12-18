import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Search, SlidersHorizontal } from 'lucide-react';
import { apiRequest, isAbortError } from '../services/api';
import {
  CATEGORIAS,
  CATEGORIA_LABELS,
  getDaysRemainingText,
} from '../utils/formatters';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  ProgressBar,
} from '../components/UIStates';

const TABS = [
  { id: 'ativa', label: 'Ativas' },
  { id: 'em_breve', label: 'Em breve' },
  { id: 'encerrada', label: 'Encerradas' },
];

const EMPTY_TAB_MSG = {
  ativa: {
    title: 'Nenhuma campanha ativa no momento',
    desc: 'Tente limpar os filtros ou confira as campanhas em breve.',
  },
  em_breve: {
    title: 'Nenhuma campanha programada',
    desc: 'Novas campanhas solidárias aparecerão aqui assim que forem agendadas.',
  },
  encerrada: {
    title: 'Nenhuma campanha encerrada',
    desc: 'Ainda não há histórico de campanhas finalizadas com esses filtros.',
  },
};

export default function CampanhasPage() {
  const [situacao, setSituacao] = useState('ativa');
  const [categoria, setCategoria] = useState('');
  const [ordering, setOrdering] = useState('fim');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState({ count: 0, results: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchCampanhas = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        params.set('situacao', situacao);
        params.set('ordering', ordering);
        params.set('page', String(page));
        if (categoria) params.set('categoria', categoria);
        if (search.trim()) params.set('search', search.trim());

        const res = await apiRequest(`/campanhas/?${params.toString()}`, {
          auth: false,
          signal,
        });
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
    [situacao, categoria, ordering, search, page]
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

  const handleTabChange = (tab) => {
    setSituacao(tab);
    setPage(1);
  };

  return (
    <section className="page-stack">
      <div className="hero-banner">
        <div>
          <span className="eyebrow">Ações solidárias</span>
          <h1>Campanhas de Doação</h1>
          <p>
            Acompanhe o progresso das metas em tempo real, escolha uma causa e registre sua entrega
            em um ponto de coleta próximo.
          </p>
        </div>
        <div className="hero-actions">
          <Link to="/pontos" className="btn btn-secondary">
            Ver pontos de coleta
          </Link>
        </div>
      </div>

      <div className="toolbar-card">
        <div className="tabs" role="tablist" aria-label="Situação da campanha">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={situacao === t.id}
              className={`tab-btn ${situacao === t.id ? 'active' : ''}`}
              onClick={() => handleTabChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="filters-row">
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

          <div className="selects-group">
            <label className="inline-filter">
              <SlidersHorizontal size={15} />
              <select
                value={categoria}
                onChange={(e) => {
                  setCategoria(e.target.value);
                  setPage(1);
                }}
                aria-label="Filtrar por categoria"
              >
                <option value="">Todas as categorias</option>
                {CATEGORIAS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <select
              value={ordering}
              onChange={(e) => {
                setOrdering(e.target.value);
                setPage(1);
              }}
              aria-label="Ordenar campanhas"
            >
              <option value="fim">Termina antes</option>
              <option value="-percentual">Mais perto da meta</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingState text="Buscando campanhas..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchCampanhas()} />
      ) : data.results.length === 0 ? (
        <EmptyState
          title={EMPTY_TAB_MSG[situacao].title}
          description={EMPTY_TAB_MSG[situacao].desc}
          action={
            (categoria || search) && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setCategoria('');
                  setSearch('');
                  setSearchInput('');
                  setPage(1);
                }}
              >
                Limpar filtros
              </button>
            )
          }
        />
      ) : (
        <>
          <div className="campaigns-grid">
            {data.results.map((camp) => (
              <Link to={`/campanhas/${camp.id}`} key={camp.id} className="campaign-card">
                <div className="campaign-thumb">
                  <img src={camp.imagem} alt={camp.titulo} loading="lazy" />
                  <span className={`category-chip cat-${camp.categoria}`}>
                    {CATEGORIA_LABELS[camp.categoria] || camp.categoria}
                  </span>
                </div>

                <div className="campaign-body">
                  <div className="campaign-meta-row">
                    <span className="days-chip">
                      <CalendarClock size={14} />
                      {getDaysRemainingText(camp)}
                    </span>
                    <span className={`percent-chip ${camp.percentual >= 100 ? 'goal-hit' : ''}`}>
                      {Number(camp.percentual).toFixed(1)}%
                    </span>
                  </div>

                  <h2>{camp.titulo}</h2>

                  <p className="goal-summary">
                    Meta: <strong>{camp.meta} {camp.unidade}</strong>
                  </p>

                  <ProgressBar
                    arrecadado={camp.arrecadado}
                    prometido={camp.prometido}
                    meta={camp.meta}
                    unidade={camp.unidade}
                  />
                </div>
              </Link>
            ))}
          </div>

          <Pagination
            count={data.count}
            page={page}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </>
      )}
    </section>
  );
}
