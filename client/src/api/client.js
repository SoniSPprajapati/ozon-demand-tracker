const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const err = new Error(
      (data && (data.error || (Array.isArray(data.errors) && data.errors.join('; ')))) ||
        `Request failed with status ${res.status}`
    );
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data;
}

function toQueryString(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const api = {
  baseUrl: API_BASE,

  getStatus: () => request('/status'),
  getConfig: () => request('/config'),
  updateConfig: (payload) => request('/config', { method: 'PUT', body: JSON.stringify(payload) }),

  getCategories: (params) => request(`/categories${toQueryString(params)}`),
  updateCategory: (ozonId, payload) =>
    request(`/categories/${encodeURIComponent(ozonId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getQueries: (params) => request(`/queries${toQueryString(params)}`),
  getProducts: (params) => request(`/products${toQueryString(params)}`),

  getTrendsOverview: (params) => request(`/trends/overview${toQueryString(params)}`),
  getRisingQueries: (params) => request(`/trends/queries${toQueryString(params)}`),
  getRisingProducts: (params) => request(`/trends/products${toQueryString(params)}`),
  getCategoryHeat: (params) => request(`/trends/categories${toQueryString(params)}`),
  getOpportunities: (params) => request(`/trends/opportunities${toQueryString(params)}`),
  getTrackedNiches: (params) => request(`/trends/niches${toQueryString(params)}`),
  getTrackedNicheHistory: (keyword, params) =>
    request(`/trends/niches/${encodeURIComponent(keyword)}${toQueryString(params)}`),
  recomputeTrends: (payload = {}) =>
    request('/trends/recompute', { method: 'POST', body: JSON.stringify(payload) }),

  triggerWorkerRun: (payload = {}) =>
    request('/worker/run', { method: 'POST', body: JSON.stringify(payload) }),
  getWorkerRuns: () => request('/worker/runs'),

  deleteAllMockData: () => request('/mock-data', { method: 'DELETE' }),
  syncGoogleTrends: (forceRefresh = false) =>
    request('/google-trends/sync', { method: 'POST', body: JSON.stringify({ forceRefresh }) }),
  getGoogleTrendsDaily: (params) => request(`/google-trends/daily${toQueryString(params)}`),
  getGoogleTrendsInterest: (params) => request(`/google-trends/interest${toQueryString(params)}`),

  uploadCsv: (type, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const endpoint = type === 'wordstat' ? '/imports/wordstat' : '/imports/ozon-seller';
    return request(endpoint, { method: 'POST', body: formData });
  },

  importWordstatRaw: (payload) =>
    request('/imports/wordstat-raw', { method: 'POST', body: JSON.stringify(payload) }),

  getExportCsvUrl: (type, params = {}) =>
    `${API_BASE}/trends/export${toQueryString({ type, ...params })}`,

  getSampleTemplateUrl: (type) => `${API_BASE}/imports/templates/${type}`,
};
