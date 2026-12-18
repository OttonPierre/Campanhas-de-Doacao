export const CATEGORIAS = [
  { value: 'alimentos', label: 'Alimentos' },
  { value: 'agasalhos', label: 'Agasalhos' },
  { value: 'livros', label: 'Livros' },
  { value: 'brinquedos', label: 'Brinquedos' },
  { value: 'higiene', label: 'Higiene' },
];

export const CATEGORIA_LABELS = Object.fromEntries(
  CATEGORIAS.map((c) => [c.value, c.label])
);

export const SITUACAO_LABELS = {
  ativa: 'Ativa',
  em_breve: 'Em breve',
  encerrada: 'Encerrada',
};

export const STATUS_DOACAO_LABELS = {
  prometida: 'Prometida',
  recebida: 'Recebida',
  cancelada: 'Cancelada',
};

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('T')[0].split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function formatDateTime(dateTimeStr) {
  if (!dateTimeStr) return '—';
  const d = new Date(dateTimeStr);
  if (Number.isNaN(d.getTime())) return dateTimeStr;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDaysRemainingText(campanha) {
  if (!campanha) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (campanha.situacao === 'em_breve') {
    const start = new Date(`${campanha.inicio}T00:00:00`);
    const diff = Math.ceil((start - today) / (1000 * 60 * 60 * 24));
    if (diff <= 0) return 'Começa hoje';
    if (diff === 1) return 'Começa amanhã';
    return `Começa em ${diff} dias`;
  }

  if (campanha.situacao === 'encerrada') {
    return `Encerrada em ${formatDate(campanha.fim)}`;
  }

  const end = new Date(`${campanha.fim}T00:00:00`);
  const diff = Math.ceil((end - today) / (1000 * 60 * 60 * 24));
  if (diff <= 0) return 'Último dia';
  if (diff === 1) return 'Falta 1 dia';
  return `Faltam ${diff} dias`;
}

export function getGoogleMapsUrl(endereco) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco || '')}`;
}
