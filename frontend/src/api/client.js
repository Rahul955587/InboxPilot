const API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const TOKEN_KEY = 'inboxpilot_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(data.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.details = data.details;
    throw err;
  }

  return data;
}

export const api = {
  register: (payload) =>
    apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => apiRequest('/api/auth/me'),

  updateSettings: (payload) =>
    apiRequest('/api/auth/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getGoogleAuthUrl: () => apiRequest('/auth/google?format=json'),

  disconnectGmail: () =>
    apiRequest('/api/auth/disconnect-gmail', {
      method: 'POST',
    }),

  deleteStoredEmails: () =>
    apiRequest('/api/auth/emails', {
      method: 'DELETE',
    }),

  getDashboardStats: () => apiRequest('/api/dashboard/stats'),

  getEmails: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        query.set(key, String(value));
      }
    });
    const qs = query.toString();
    return apiRequest(`/api/emails${qs ? `?${qs}` : ''}`);
  },

  getEmailById: (id) => apiRequest(`/api/emails/${id}`),

  syncEmails: (payload = {}) =>
    apiRequest('/api/emails/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  classifyEmail: (id) =>
    apiRequest(`/api/ai/classify/${id}`, {
      method: 'POST',
    }),

  classifyBatch: (limit = 10) =>
    apiRequest('/api/ai/classify-batch', {
      method: 'POST',
      body: JSON.stringify({ limit }),
    }),

  generateReply: ({ emailId, tone = 'professional' }) =>
    apiRequest('/api/ai/generate-reply', {
      method: 'POST',
      body: JSON.stringify({ emailId, tone }),
    }),

  getDrafts: (status = 'all') =>
    apiRequest(`/api/drafts${status && status !== 'all' ? `?status=${status}` : ''}`),

  saveDraftToGmail: ({ emailId, draftId, replyText }) =>
    apiRequest(`/api/emails/${emailId}/save-draft`, {
      method: 'POST',
      body: JSON.stringify({ draftId, replyText }),
    }),

  updateDraft: (draftId, replyText) =>
    apiRequest(`/api/drafts/${draftId}`, {
      method: 'PATCH',
      body: JSON.stringify({ replyText }),
    }),

  deleteDraft: (draftId) =>
    apiRequest(`/api/drafts/${draftId}`, {
      method: 'DELETE',
    }),

  getReviewQueue: (status = 'pending') =>
    apiRequest(`/api/review?status=${encodeURIComponent(status)}`),

  patchReviewItem: (id, action) =>
    apiRequest(`/api/review/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    }),

  getDigests: () => apiRequest('/api/digest'),

  generateDigest: (payload = {}) =>
    apiRequest('/api/digest/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
