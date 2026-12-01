import { apiFetch, getToken, setSession } from './api.js';

if (getToken()) {
  apiFetch('/auth/me')
    .then(() => {
      window.location.href = '/index.html';
    })
    .catch(() => {});
}

let mode = 'login';

const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const nameWrap = document.getElementById('name-field-wrap');
const nameInput = document.getElementById('auth-name');
const emailInput = document.getElementById('auth-email');
const passwordInput = document.getElementById('auth-password');
const togglePasswordBtn = document.getElementById('toggle-password-btn');
const passwordEyeIcon = document.getElementById('password-eye-icon');
const authHeading = document.getElementById('auth-heading');
const submitBtn = document.getElementById('auth-submit-btn');
const submitLabel = document.getElementById('auth-submit-label');
const errorBanner = document.getElementById('auth-error-banner');
const errorMsg = document.getElementById('auth-error-msg');
const form = document.getElementById('auth-form');
const statusNote = document.getElementById('backend-status-note');

function setMode(nextMode) {
  mode = nextMode;
  errorBanner.classList.add('hidden');
  errorBanner.classList.remove('flex');

  if (mode === 'register') {
    tabRegister.className = 'py-1.5 rounded-sm font-label text-label-lg bg-light-surface-container-lowest text-light-primary shadow-sm transition-colors duration-state-change';
    tabLogin.className = 'py-1.5 rounded-sm font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change';
    nameWrap.classList.remove('hidden');
    nameWrap.classList.add('flex');
    authHeading.textContent = 'Create your ResuFit account';
    submitLabel.textContent = 'Create Account';
    passwordInput.autocomplete = 'new-password';
  } else {
    tabLogin.className = 'py-1.5 rounded-sm font-label text-label-lg bg-light-surface-container-lowest text-light-primary shadow-sm transition-colors duration-state-change';
    tabRegister.className = 'py-1.5 rounded-sm font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change';
    nameWrap.classList.add('hidden');
    nameWrap.classList.remove('flex');
    authHeading.textContent = 'Sign in to ResuFit';
    submitLabel.textContent = 'Sign In';
    passwordInput.autocomplete = 'current-password';
  }
}

tabLogin.addEventListener('click', () => setMode('login'));
tabRegister.addEventListener('click', () => setMode('register'));

togglePasswordBtn.addEventListener('click', () => {
  const isPassword = passwordInput.type === 'password';
  passwordInput.type = isPassword ? 'text' : 'password';
  passwordEyeIcon.textContent = isPassword ? 'visibility_off' : 'visibility';
  togglePasswordBtn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBanner.classList.add('hidden');
  errorBanner.classList.remove('flex');
  submitBtn.disabled = true;
  submitLabel.textContent = mode === 'register' ? 'Creating account...' : 'Signing in...';

  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const name = nameInput.value.trim();

    if (!email || !email.includes('@')) {
      throw new Error('Enter a valid email address.');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    if (mode === 'register' && name.length < 2) {
      throw new Error('Enter your full name (at least 2 characters).');
    }

    const endpoint = mode === 'register' ? '/auth/register' : '/auth/login';
    const payload = mode === 'register' ? { email, name, password } : { email, password };
    const result = await apiFetch(endpoint, { method: 'POST', body: payload, auth: false });

    setSession({ token: result.token, user: result.user });
    window.location.href = '/index.html';
  } catch (err) {
    errorMsg.textContent = err.details?.[0]?.message || err.message;
    errorBanner.classList.remove('hidden');
    errorBanner.classList.add('flex');
  } finally {
    submitBtn.disabled = false;
    submitLabel.textContent = mode === 'register' ? 'Create Account' : 'Sign In';
  }
});

apiFetch('/health', { auth: false })
  .then((health) => {
    const storage = health.storage?.driver === 'mongo' ? 'MongoDB' : 'In-Memory';
    const engine = health.matchingEngine?.llmConfigured ? 'Hybrid AI' : 'Deterministic Fallback';
    statusNote.textContent = `API Online · Storage: ${storage} · Engine: ${engine}`;
  })
  .catch(() => {
    statusNote.textContent = 'Backend API unreachable — start the server with npm run dev.';
  });
