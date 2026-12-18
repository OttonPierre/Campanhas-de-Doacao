import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, ExternalLink, MapPin } from 'lucide-react';
import { fetchAllPages, isAbortError } from '../services/api';
import {
  CATEGORIA_LABELS,
  getDaysRemainingText,
  getGoogleMapsUrl,
} from '../utils/formatters';
import { EmptyState, ErrorState, LoadingState, ProgressBar } from '../components/UIStates';

export default function PontosPage() {
  const [pontos, setPontos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedPonto, setSelectedPonto] = useState(null);
  const [campanhasPonto, setCampanhasPonto] = useState([]);
  const [loadingCampanhas, setLoadingCampanhas] = useState(false);
  const [errorCampanhas, setErrorCampanhas] = useState('');

  const fetchPontos = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const lista = await fetchAllPages('/pontos/', { auth: false, signal });
      setPontos(lista);
      setSelectedPonto((prev) => {
        if (prev && lista.some((p) => p.id === prev.id)) return prev;
        return lista[0] || null;
      });
    } catch (err) {
      if (isAbortError(err)) return;
      setError(err.message || 'Erro ao carregar pontos de coleta.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchPontos(controller.signal);
    return () => controller.abort();
  }, [fetchPontos]);

  const fetchCampanhasDoPonto = useCallback(async (pontoId, signal) => {
    if (!pontoId) return;
    setLoadingCampanhas(true);
    setErrorCampanhas('');
    try {
      const lista = await fetchAllPages(`/campanhas/?ponto=${pontoId}&situacao=ativa`, {
        auth: false,
        signal,
      });
      setCampanhasPonto(lista);
    } catch (err) {
      if (isAbortError(err)) return;
      setErrorCampanhas(err.message || 'Erro ao carregar campanhas do ponto.');
    } finally {
      if (!signal?.aborted) {
        setLoadingCampanhas(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedPonto?.id) return;
    const controller = new AbortController();
    fetchCampanhasDoPonto(selectedPonto.id, controller.signal);
    return () => controller.abort();
  }, [selectedPonto, fetchCampanhasDoPonto]);

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">Onde entregar</span>
          <h1>Pontos de coleta</h1>
          <p>Clique em um ponto para ver as campanhas ativas que recebem doações no local.</p>
        </div>
      </div>

      {loading ? (
        <LoadingState text="Carregando pontos de coleta..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchPontos()} />
      ) : pontos.length === 0 ? (
        <EmptyState
          title="Nenhum ponto de coleta ativo"
          description="Volte em breve para conferir os locais de entrega disponíveis."
        />
      ) : (
        <div className="points-layout">
          <div className="points-column">
            {pontos.map((ponto) => {
              const isSelected = selectedPonto?.id === ponto.id;
              return (
                <div
                  key={ponto.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedPonto(ponto)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedPonto(ponto);
                    }
                  }}
                  className={`card point-select-card ${isSelected ? 'selected' : ''}`}
                >
                  <div className="point-card-top">
                    <MapPin size={18} />
                    <h2>{ponto.nome}</h2>
                  </div>
                  <p className="point-address">{ponto.endereco}</p>
                  <div className="point-card-bottom">
                    <span className="point-hours">
                      <Clock size={14} />
                      {ponto.horario}
                    </span>
                    <a
                      href={getGoogleMapsUrl(ponto.endereco)}
                      target="_blank"
                      rel="noreferrer"
                      className="map-link"
                      onClick={(e) => e.stopPropagation()}
                    >
                      Abrir no mapa
                      <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card selected-point-panel">
            {selectedPonto && (
              <>
                <div className="panel-head">
                  <span className="eyebrow">Recebendo em</span>
                  <h2>{selectedPonto.nome}</h2>
                  <p>{selectedPonto.endereco}</p>
                </div>

                {loadingCampanhas ? (
                  <LoadingState text="Carregando campanhas deste ponto..." />
                ) : errorCampanhas ? (
                  <ErrorState
                    message={errorCampanhas}
                    onRetry={() => fetchCampanhasDoPonto(selectedPonto.id)}
                  />
                ) : campanhasPonto.length === 0 ? (
                  <EmptyState
                    title="Sem campanhas ativas neste ponto"
                    description="Atualmente este ponto não está vinculado a campanhas ativas."
                  />
                ) : (
                  <div className="mini-campaigns-list">
                    {campanhasPonto.map((camp) => (
                      <Link
                        key={camp.id}
                        to={`/campanhas/${camp.id}`}
                        className="mini-campaign-item"
                      >
                        <div className="mini-campaign-top">
                          <span className={`category-chip cat-${camp.categoria}`}>
                            {CATEGORIA_LABELS[camp.categoria] || camp.categoria}
                          </span>
                          <span className="days-chip">{getDaysRemainingText(camp)}</span>
                        </div>
                        <h3>{camp.titulo}</h3>
                        <ProgressBar
                          arrecadado={camp.arrecadado}
                          prometido={camp.prometido}
                          meta={camp.meta}
                          unidade={camp.unidade}
                        />
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
