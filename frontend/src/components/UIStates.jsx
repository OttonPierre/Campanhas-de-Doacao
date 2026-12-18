import { AlertCircle, ChevronLeft, ChevronRight, Inbox, RefreshCw } from 'lucide-react';
import { formatDate } from '../utils/formatters';

export function LoadingState({ text = 'Carregando dados...' }) {
  return (
    <div className="state-box" role="status">
      <div className="spinner" />
      <p>{text}</p>
    </div>
  );
}

export function ErrorState({ message = 'Não foi possível carregar os dados.', onRetry }) {
  return (
    <div className="state-box state-error" role="alert">
      <AlertCircle size={30} />
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          <RefreshCw size={16} />
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action = null }) {
  return (
    <div className="state-box state-empty">
      <Inbox size={34} />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Pagination({ count, page, pageSize = 10, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil((count || 0) / pageSize));
  if (!count || totalPages <= 1) return null;

  return (
    <div className="pagination">
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft size={16} />
        Anterior
      </button>
      <span className="pagination-info">
        Página {page} de {totalPages} ({count} registros)
      </span>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Próxima
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

export function ProgressBar({ arrecadado = 0, prometido = 0, meta = 1, unidade = '' }) {
  const safeMeta = Math.max(1, Number(meta) || 1);
  const recPct = Math.min(100, (arrecadado / safeMeta) * 100);
  const promPct = Math.min(Math.max(0, 100 - recPct), (prometido / safeMeta) * 100);

  return (
    <div className="progress-block">
      <div className="progress-track" aria-label="Progresso da meta">
        <div
          className="progress-fill-received"
          style={{ width: `${recPct}%` }}
          title={`Arrecadado: ${arrecadado} ${unidade}`}
        />
        {promPct > 0 && (
          <div
            className="progress-fill-promised"
            style={{ width: `${promPct}%` }}
            title={`Prometido: ${prometido} ${unidade}`}
          />
        )}
      </div>
      <div className="progress-legend">
        <span className="legend-item">
          <i className="dot dot-received" />
          Arrecadado: <strong>{arrecadado}</strong> {unidade}
        </span>
        <span className="legend-item">
          <i className="dot dot-promised" />
          Prometido: <strong>{prometido}</strong> {unidade}
        </span>
      </div>
    </div>
  );
}

export function ProgressChart({ data = [], meta = 1, unidade = '' }) {
  if (!data.length) {
    return (
      <p className="muted-note">
        Ainda não há entregas confirmadas para exibir a evolução diária.
      </p>
    );
  }

  const width = 640;
  const height = 220;
  const padLeft = 48;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const maxAcumulado = Math.max(
    meta,
    ...data.map((d) => Number(d.acumulado || 0)),
    1
  );

  const barWidth = Math.min(38, Math.max(10, chartW / Math.max(data.length * 1.8, 1)));
  const stepX = data.length > 1 ? chartW / (data.length - 1) : chartW / 2;

  const yPos = (val) => padTop + chartH - (val / maxAcumulado) * chartH;
  const metaY = yPos(meta);

  const linePoints = data
    .map((d, idx) => {
      const x = data.length === 1 ? padLeft + chartW / 2 : padLeft + idx * stepX;
      return `${x},${yPos(d.acumulado)}`;
    })
    .join(' ');

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="progress-svg" role="img" aria-label="Gráfico de arrecadação por dia">
        {[0, 0.5, 1].map((frac) => {
          const val = Math.round(maxAcumulado * frac);
          const y = yPos(val);
          return (
            <g key={frac}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#e2e8e4" strokeDasharray="3 3" />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#52665f">
                {val}
              </text>
            </g>
          );
        })}

        <line
          x1={padLeft}
          y1={metaY}
          x2={width - padRight}
          y2={metaY}
          stroke="#d97706"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />
        <text x={width - padRight} y={metaY - 6} textAnchor="end" fontSize="11" fill="#b45309" fontWeight="600">
          Meta ({meta} {unidade})
        </text>

        {data.map((d, idx) => {
          const cx = data.length === 1 ? padLeft + chartW / 2 : padLeft + idx * stepX;
          const barY = yPos(d.quantidade);
          const barH = padTop + chartH - barY;
          return (
            <g key={d.data}>
              <rect
                x={cx - barWidth / 2}
                y={barY}
                width={barWidth}
                height={Math.max(2, barH)}
                rx="4"
                fill="#99f6e4"
              >
                <title>{`${formatDate(d.data)}: +${d.quantidade} ${unidade} (acumulado: ${d.acumulado} ${unidade})`}</title>
              </rect>
              {(data.length <= 8 || idx === 0 || idx === data.length - 1 || idx % 2 === 0) && (
                <text x={cx} y={height - 12} textAnchor="middle" fontSize="10.5" fill="#52665f">
                  {formatDate(d.data).slice(0, 5)}
                </text>
              )}
            </g>
          );
        })}

        {data.length > 1 && (
          <polyline
            fill="none"
            stroke="#0f766e"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={linePoints}
          />
        )}

        {data.map((d, idx) => {
          const cx = data.length === 1 ? padLeft + chartW / 2 : padLeft + idx * stepX;
          const cy = yPos(d.acumulado);
          return (
            <circle key={`pt-${d.data}`} cx={cx} cy={cy} r="4.5" fill="#0f766e" stroke="#ffffff" strokeWidth="2">
              <title>{`${formatDate(d.data)} — Acumulado: ${d.acumulado} ${unidade} (+${d.quantidade} no dia)`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="progress-legend">
        <span className="legend-item">
          <i className="dot" style={{ background: '#99f6e4' }} />
          Recebido no dia
        </span>
        <span className="legend-item">
          <i className="dot dot-received" />
          Acumulado ({unidade})
        </span>
        <span className="legend-item">
          <i className="dot dot-promised" />
          Linha da meta
        </span>
      </div>
    </div>
  );
}
