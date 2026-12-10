import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE,
  timeout: 120000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('mira_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response.data?.data ?? response.data,
  (error) => {
    const message =
      error.response?.data?.error?.message ||
      error.message ||
      'An unexpected network error occurred';
    const code = error.response?.data?.error?.code || 'REQUEST_FAILED';
    const status = error.response?.status || 0;

    if (status === 401) {
      localStorage.removeItem('mira_token');
    }

    const err = new Error(message);
    err.code = code;
    err.status = status;
    return Promise.reject(err);
  }
);

export const authApi = {
  login: (payload) => apiClient.post('/auth/login', payload),
  register: (payload) => apiClient.post('/auth/register', payload),
  me: () => apiClient.get('/auth/me'),
};

export const schemesApi = {
  list: (params) => apiClient.get('/schemes', { params }),
  create: (payload) => apiClient.post('/schemes', payload),
  update: (id, payload) => apiClient.patch(`/schemes/${id}`, payload),
  remove: (id) => apiClient.delete(`/schemes/${id}`),
};

export const ingestionApi = {
  sync: (payload) => apiClient.post('/ingestion/sync', payload),
  logs: (params) => apiClient.get('/ingestion/logs', { params }),
};

export const integrationsApi = {
  status: () => apiClient.get('/integrations/status'),
  accounts: () => apiClient.get('/integrations/accounts'),
  metaAuthUrl: () => apiClient.get('/integrations/meta/auth-url'),
  disconnectAccount: (id) => apiClient.delete(`/integrations/accounts/${id}`),
  geminiUsage: () => apiClient.get('/integrations/gemini/usage'),
  resetGeminiUsage: () => apiClient.post('/integrations/gemini/usage/reset'),
  testGemini: (keyId = null) => apiClient.post('/integrations/gemini/test', keyId ? { keyId } : {}),
  geminiKeys: () => apiClient.get('/integrations/gemini/keys'),
  addGeminiKey: (payload) => apiClient.post('/integrations/gemini/keys', payload),
  deleteGeminiKey: (id) => apiClient.delete(`/integrations/gemini/keys/${id}`),
};

export const analyticsApi = {
  overview: (params) => apiClient.get('/analytics/overview', { params }),
  trends: (params) => apiClient.get('/analytics/trends', { params }),
  platforms: (params) => apiClient.get('/analytics/platforms', { params }),
  viral: (params) => apiClient.get('/analytics/viral', { params }),
  heatmap: (params) => apiClient.get('/analytics/heatmap', { params }),
  scanRegions: () => apiClient.post('/analytics/heatmap/scan'),
};

export const sentimentApi = {
  topics: (params) => apiClient.get('/sentiment/topics', { params }),
  comments: (params) => apiClient.get('/sentiment/comments', { params }),
  analyze: (payload) => apiClient.post('/sentiment/analyze', payload),
};

export const creatorsApi = {
  list: (params) => apiClient.get('/creators', { params }),
  get: (id) => apiClient.get(`/creators/${id}`),
  recalculate: (payload) => apiClient.post('/creators/recalculate', payload),
};

export const insightsApi = {
  list: (params) => apiClient.get('/ai-insights', { params }),
  generate: (payload) => apiClient.post('/ai-insights/generate', payload),
};

export const problemsApi = {
  list: (params) => apiClient.get('/problems', { params }),
  detect: (payload) => apiClient.post('/problems/detect', payload),
  updateStatus: (id, status) => apiClient.patch(`/problems/${id}`, { status }),
  chat: (payload) => apiClient.post('/problems/chat', payload),
};

