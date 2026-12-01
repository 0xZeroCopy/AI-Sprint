const TOKEN_KEY = 'resufit:token';
const USER_KEY = 'resufit:user';
const LAST_RESUME_KEY = 'resufit:lastResumeId';
const LAST_REPORT_KEY = 'resufit:lastReportId';

export function getToken() {
  return window.localStorage.getItem(TOKEN_KEY) || '';
}

export function getUser() {
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession({ token, user }) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  window.localStorage.removeItem(LAST_RESUME_KEY);
  window.localStorage.removeItem(LAST_REPORT_KEY);
}

export function setLastIds({ resumeId, reportId }) {
  if (resumeId) window.localStorage.setItem(LAST_RESUME_KEY, resumeId);
  if (reportId) window.localStorage.setItem(LAST_REPORT_KEY, reportId);
}

export function getLastIds() {
  return {
    resumeId: window.localStorage.getItem(LAST_RESUME_KEY) || '',
    reportId: window.localStorage.getItem(LAST_REPORT_KEY) || '',
  };
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function apiFetch(path, { method = 'GET', body, isFormData = false, auth = true } = {}) {
  const headers = {};
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (!isFormData && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) {
      clearSession();
      window.location.href = '/login.html';
    }
    const msg = data?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.code = data?.error?.code;
    err.details = data?.error?.details;
    throw err;
  }

  return data;
}

export async function requireSession() {
  const token = getToken();
  if (!token) {
    window.location.href = '/login.html';
    return null;
  }
  try {
    const { user } = await apiFetch('/auth/me');
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  } catch {
    clearSession();
    window.location.href = '/login.html';
    return null;
  }
}

export function wireSignOut(btnId = 'sign-out-btn') {
  const btn = document.getElementById(btnId);
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      clearSession();
      window.location.href = '/login.html';
    });
  }
}
