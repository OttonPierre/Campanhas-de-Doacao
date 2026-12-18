const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');

const ACCESS_KEY = 'campanhas_access_token';
const REFRESH_KEY = 'campanhas_refresh_token';

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function isAbortError(error) {
  return Boolean(error && error.name === 'AbortError');
}

export function getTokens() {
  return {
    access: localStorage.getItem(ACCESS_KEY),
    refresh: localStorage.getItem(REFRESH_KEY),
  };
}

export function setTokens(access, refresh) {
  if (access) localStorage.setItem(ACCESS_KEY, access);
  if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

function stringifyErrorValue(val) {
  if (Array.isArray(val)) {
    return val.map(stringifyErrorValue).filter(Boolean).join(' ');
  }
  if (val && typeof val === 'object') {
    return Object.values(val).map(stringifyErrorValue).filter(Boolean).join(' ');
  }
  return val == null ? '' : String(val);
}

export function extractFieldErrors(error) {
  if (!error || !error.data || typeof error.data !== 'object') {
    return { fields: {}, general: error?.message || 'Ocorreu um erro inesperado.' };
  }

  const fields = {};
  let general = '';

  for (const [key, val] of Object.entries(error.data)) {
    const msg = stringifyErrorValue(val);
    if (!msg) continue;
    if (key === 'detail' || key === 'non_field_errors') {
      general = general ? `${general} ${msg}` : msg;
    } else {
      fields[key] = msg;
    }
  }

  if (!general && Object.keys(fields).length === 0) {
    general = error.message || 'Dados inválidos. Verifique os campos informados.';
  }

  return { fields, general };
}

let refreshPromise = null;

async function refreshAccessToken() {
  const { refresh } = getTokens();
  if (!refresh) return null;

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/auth/renovar/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json().catch(() => null);
        if (data?.access) {
          setTokens(data.access, null);
          return data.access;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

export async function apiRequest(path, options = {}, retryOn401 = true) {
  const { method = 'GET', body = null, headers = {}, auth = true, signal } = options;
  const url = path.startsWith('http') ? path : `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;

  const reqHeaders = { ...headers };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && body !== null && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const { access } = getTokens();
    if (access) {
      reqHeaders.Authorization = `Bearer ${access}`;
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: reqHeaders,
      body: body === null ? undefined : isFormData ? body : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    throw new ApiError('Não foi possível conectar ao servidor. Verifique sua conexão.', 0);
  }

  if (response.status === 401 && auth && retryOn401) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return apiRequest(path, options, false);
    }
    clearTokens();
    window.dispatchEvent(new CustomEvent('auth:expired'));
    throw new ApiError('Sua sessão expirou. Faça login novamente.', 401);
  }

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    if (response.status === 403) {
      throw new ApiError('Você não tem permissão para esta ação.', 403, data);
    }
    if (response.status === 404) {
      throw new ApiError('Não encontrado.', 404, data);
    }
    const detail =
      data?.detail ||
      (Array.isArray(data?.non_field_errors) ? data.non_field_errors.join(' ') : null) ||
      'Erro ao processar a solicitação.';
    throw new ApiError(detail, response.status, data);
  }

  return data;
}

export async function fetchAllPages(path, options = {}) {
  let nextPath = path;
  const all = [];
  while (nextPath) {
    const data = await apiRequest(nextPath, options);
    if (Array.isArray(data)) {
      return data;
    }
    if (data?.results) {
      all.push(...data.results);
    }
    nextPath = data?.next || null;
  }
  return all;
}
