import {
  apiFetch,
  escapeHtml,
  getLastIds,
  requireSession,
  setLastIds,
  wireSignOut,
} from './api.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTS = ['pdf', 'docx', 'txt', 'md'];

const state = {
  inputMode: 'file', // 'file' | 'text'
  selectedFile: null,
  savedResumes: [],
};

const userNameLabel = document.getElementById('user-name-label');
const engineStatusLabel = document.getElementById('engine-status-label');
const cacheHashLabel = document.getElementById('cache-hash-label');
const toggleModeBtn = document.getElementById('toggle-resume-mode');
const savedResumeWrap = document.getElementById('saved-resume-select-wrap');
const savedResumeSelect = document.getElementById('saved-resume-select');
const resumeFilePanel = document.getElementById('resume-file-panel');
const resumeTextPanel = document.getElementById('resume-text-panel');
const fileInput = document.getElementById('resume-file-input');
const dropzoneArea = document.getElementById('dropzone-area');
const activeFileChip = document.getElementById('active-file-chip');
const fileNameLabel = document.getElementById('file-name-label');
const fileMetaLabel = document.getElementById('file-meta-label');
const clearFileBtn = document.getElementById('clear-file-btn');
const resumeRawText = document.getElementById('resume-raw-text');
const resumeErrorBanner = document.getElementById('resume-error-banner');
const resumeErrorTitle = document.getElementById('resume-error-title');
const resumeErrorMsg = document.getElementById('resume-error-msg');
const fallbackPasteBtn = document.getElementById('fallback-paste-btn');
const jdTitleInput = document.getElementById('jd-title-input');
const jdTextarea = document.getElementById('jd-textarea');
const jdCharCount = document.getElementById('jd-char-count');
const forceDeterministicCheckbox = document.getElementById('force-deterministic');
const loadSampleBtn = document.getElementById('load-sample-btn');
const analyzeBtn = document.getElementById('analyze-btn');
const analyzeBtnLabel = document.getElementById('analyze-btn-label');
const pipelineAlerts = document.getElementById('pipeline-alerts');
const emptyReportCard = document.getElementById('empty-report-card');
const reportResults = document.getElementById('report-results');
const reportTitle = document.getElementById('report-title');
const reportModeBadge = document.getElementById('report-mode-badge');
const reportModeText = document.getElementById('report-mode-text');
const reportSubtitle = document.getElementById('report-subtitle');
const matchScoreValue = document.getElementById('match-score-value');
const matchProgressBar = document.getElementById('match-progress-bar');
const mustHaveSummary = document.getElementById('must-have-summary');
const niceHaveSummary = document.getElementById('nice-have-summary');
const breakdownStrip = document.getElementById('breakdown-strip');
const missingSkillsList = document.getElementById('missing-skills-list');
const matchedSkillsChips = document.getElementById('matched-skills-chips');

function switchInputMode(mode) {
  state.inputMode = mode;
  if (mode === 'text') {
    resumeFilePanel.classList.add('hidden');
    resumeTextPanel.classList.remove('hidden');
    resumeTextPanel.classList.add('flex');
    toggleModeBtn.querySelector('span').textContent = 'Upload file instead';
  } else {
    resumeTextPanel.classList.add('hidden');
    resumeTextPanel.classList.remove('flex');
    resumeFilePanel.classList.remove('hidden');
    toggleModeBtn.querySelector('span').textContent = 'Paste text instead';
  }
}

function showResumeError(title, msg) {
  resumeErrorTitle.textContent = title;
  resumeErrorMsg.textContent = msg;
  resumeErrorBanner.classList.remove('hidden');
  resumeErrorBanner.classList.add('flex');
}

function hideResumeError() {
  resumeErrorBanner.classList.add('hidden');
  resumeErrorBanner.classList.remove('flex');
}

function addPipelineAlert(variant, message) {
  const isError = variant === 'error';
  const div = document.createElement('div');
  div.setAttribute('role', 'alert');
  div.className = `flex items-start gap-gutter-sm p-gutter-md rounded-md ${
    isError
      ? 'bg-light-error-container text-light-on-error-container'
      : 'bg-warning-container text-on-warning-container'
  }`;
  div.innerHTML = `
    <span class="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">${
      isError ? 'error' : 'info'
    }</span>
    <span class="font-body text-body-sm">${escapeHtml(message)}</span>
  `;
  pipelineAlerts.appendChild(div);
}

function setSelectedFile(file) {
  hideResumeError();
  if (!file) {
    state.selectedFile = null;
    activeFileChip.classList.add('hidden');
    activeFileChip.classList.remove('flex');
    return;
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!ALLOWED_EXTS.includes(ext)) {
    showResumeError('Unsupported file format', `".${ext}" is not supported. Use PDF, DOCX, TXT, or MD.`);
    return;
  }
  if (file.size > MAX_FILE_BYTES) {
    showResumeError('File too large', 'Resume exceeds the 5 MB limit.');
    return;
  }

  state.selectedFile = file;
  savedResumeSelect.value = '';
  fileNameLabel.textContent = file.name;
  fileMetaLabel.textContent = `${Math.max(1, Math.round(file.size / 1024))} KB · ready to parse`;
  activeFileChip.classList.remove('hidden');
  activeFileChip.classList.add('flex');
}

function bucketBadge(bucket, tier) {
  if (bucket === 'add_immediately') {
    return {
      cls: 'bg-light-secondary-container text-light-on-secondary-container',
      label: 'Add Immediately (Implied)',
    };
  }
  if (tier === 'required') {
    return {
      cls: 'bg-light-error-container text-light-on-error-container',
      label: bucket === 'high_priority' ? 'Must-have · High ROI' : 'Must-have',
    };
  }
  return {
    cls: 'bg-warning-container text-on-warning-container',
    label: 'Nice-to-have',
  };
}

function renderReport(report, { cached = false } = {}) {
  emptyReportCard.classList.add('hidden');
  reportResults.classList.remove('hidden');
  reportResults.classList.add('flex');

  setLastIds({ resumeId: report.resumeId, reportId: report.id });
  cacheHashLabel.textContent = `hash:${(report.resumeHash || report.id || '').slice(0, 6)}`;

  reportTitle.textContent = report.summary?.jobTitle || 'Match Report';
  const modeLabel =
    report.engineMode === 'hybrid'
      ? cached
        ? 'Hybrid AI · Cached'
        : 'Hybrid AI'
      : cached
        ? 'Deterministic · Cached'
        : 'Deterministic Engine';
  reportModeText.textContent = modeLabel;
  reportModeBadge.className = `inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full ${
    report.engineMode === 'hybrid'
      ? 'bg-success-container text-on-success-container'
      : 'bg-light-secondary-container text-light-on-secondary-container'
  }`;

  const exp = report.breakdown?.experience;
  reportSubtitle.textContent = `${(report.summary?.verdict || 'match').replace(/_/g, ' ').toUpperCase()} · ${exp?.detail || 'Score breakdown'}`;

  const score = Number(report.overallScore || 0);
  matchScoreValue.textContent = `${score}%`;
  matchProgressBar.style.width = `${score}%`;
  matchProgressBar.className = `h-full rounded-full transition-all duration-surface-enter ${
    score >= 70 ? 'bg-light-primary' : score >= 45 ? 'bg-warning' : 'bg-light-error'
  }`;

  const req = report.breakdown?.requiredSkills;
  const pref = report.breakdown?.preferredSkills;
  mustHaveSummary.textContent = `${req?.matchedCount ?? 0} / ${req?.totalCount ?? 0} must-have skills matched`;
  niceHaveSummary.textContent =
    pref && pref.totalCount > 0
      ? `${pref.matchedCount} / ${pref.totalCount} nice-to-have skills matched`
      : 'No nice-to-have skills specified in JD';

  const breakdownItems = [
    { label: 'Required Skills', score: req?.score ?? 100, weight: req?.weight ?? 45 },
    {
      label: 'Preferred Skills',
      score: pref?.score === null ? 'N/A' : `${pref?.score ?? 0}%`,
      weight: pref?.weight ?? 0,
      raw: true,
    },
    { label: 'Experience Fit', score: exp?.score ?? 0, weight: exp?.weight ?? 20 },
    {
      label: 'Domain Relevance',
      score: report.breakdown?.domainRelevance?.score ?? 0,
      weight: report.breakdown?.domainRelevance?.weight ?? 20,
    },
  ];

  breakdownStrip.innerHTML = breakdownItems
    .map(
      (item) => `
      <div class="flex flex-col gap-0.5">
        <span class="font-label text-label-sm text-light-on-surface-variant">${escapeHtml(item.label)} (${item.weight}%)</span>
        <span class="font-title text-title-md text-light-on-surface tabular-nums">${
          item.raw ? escapeHtml(item.score) : `${item.score}%`
        }</span>
      </div>`
    )
    .join('');

  const missing = report.missingSkills || [];
  if (missing.length === 0) {
    missingSkillsList.innerHTML = `
      <div class="p-gutter-md rounded-md bg-success-container text-on-success-container font-body text-body-sm">
        No missing taxonomy skills detected for this job description.
      </div>`;
  } else {
    missingSkillsList.innerHTML = missing
      .map((skill, idx) => {
        const badge = bucketBadge(skill.priorityBucket, skill.tier);
        const reasons = (skill.reasons || []).slice(0, 3).join(' · ');
        return `
        <div class="flex items-start justify-between gap-gutter-md p-gutter-md rounded-md bg-light-surface-container-low">
          <div class="flex flex-col gap-1">
            <div class="flex flex-wrap items-center gap-gutter-sm">
              <span class="font-mono text-mono-sm text-light-on-surface-variant">#${idx + 1}</span>
              <span class="font-title text-title-md text-light-on-surface">${escapeHtml(skill.name)}</span>
              <span class="inline-flex items-center px-gutter-sm py-0.5 rounded-full ${badge.cls}">
                <span class="font-label text-label-sm">${escapeHtml(badge.label)}</span>
              </span>
            </div>
            <span class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(skill.suggestion)}</span>
            ${
              reasons
                ? `<span class="font-label text-label-sm text-light-outline">${escapeHtml(reasons)}</span>`
                : ''
            }
          </div>
          <span class="font-mono text-mono-sm text-light-primary shrink-0 tabular-nums">P${skill.priorityScore}</span>
        </div>`;
      })
      .join('');
  }

  const matched = report.matchedSkills || [];
  if (matched.length === 0) {
    matchedSkillsChips.innerHTML = `<span class="font-body text-body-sm text-light-on-surface-variant">No matching skills found yet.</span>`;
  } else {
    matchedSkillsChips.innerHTML = matched
      .map((skill) => {
        const aliasDiff = (skill.matchedAliases || []).find(
          (a) => a.toLowerCase() !== skill.name.toLowerCase()
        );
        if (aliasDiff) {
          return `
          <span class="inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">sync_alt</span>
            <span class="font-mono text-mono-sm">${escapeHtml(aliasDiff)} → ${escapeHtml(skill.name)}</span>
          </span>`;
        }
        return `
        <span class="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-success-container text-on-success-container">
          <span class="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>
          <span class="font-label text-label-sm">${escapeHtml(skill.name)}</span>
          <span class="font-mono text-mono-sm opacity-75">(${escapeHtml(skill.matchType)})</span>
        </span>`;
      })
      .join('');
  }
}

async function loadSavedResumes() {
  const { items } = await apiFetch('/resumes?limit=20');
  state.savedResumes = items || [];
  if (state.savedResumes.length > 0) {
    savedResumeWrap.classList.remove('hidden');
    savedResumeWrap.classList.add('flex');
    const currentVal = savedResumeSelect.value;
    savedResumeSelect.innerHTML =
      '<option value="">-- Upload new file or paste text --</option>' +
      state.savedResumes
        .map(
          (r) =>
            `<option value="${escapeHtml(r.id)}">${escapeHtml(r.filename)} (${r.skills?.length || 0} skills)</option>`
        )
        .join('');
    if (currentVal) savedResumeSelect.value = currentVal;
  }
}

async function runAnalysis() {
  pipelineAlerts.innerHTML = '';
  hideResumeError();

  const jobDescription = jdTextarea.value.trim();
  if (jobDescription.length < 30) {
    addPipelineAlert('error', 'Job description must be at least 30 characters.');
    return;
  }

  const chosenResumeId = savedResumeSelect.value;
  const forceDeterministic = forceDeterministicCheckbox.checked;

  analyzeBtn.disabled = true;
  analyzeBtnLabel.textContent = 'Analyzing Match...';

  try {
    let response;
    if (chosenResumeId) {
      response = await apiFetch('/matches', {
        method: 'POST',
        body: {
          resumeId: chosenResumeId,
          jobDescription,
          jobTitle: jdTitleInput.value.trim() || undefined,
          forceDeterministic,
        },
      });
    } else if (state.inputMode === 'file' && state.selectedFile) {
      const formData = new FormData();
      formData.append('resume', state.selectedFile);
      formData.append('jobDescription', jobDescription);
      if (jdTitleInput.value.trim()) formData.append('jobTitle', jdTitleInput.value.trim());
      if (forceDeterministic) formData.append('forceDeterministic', 'true');

      response = await apiFetch('/matches', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
    } else {
      const text = resumeRawText.value.trim();
      if (text.length < 30) {
        if (state.inputMode === 'file') {
          showResumeError('No resume selected', 'Upload a PDF/DOCX/TXT file, select a saved resume, or switch to Paste Text.');
        } else {
          showResumeError('Resume text too short', 'Paste at least 30 characters of resume text.');
        }
        return;
      }

      response = await apiFetch('/matches', {
        method: 'POST',
        body: {
          resumeText: text,
          jobDescription,
          jobTitle: jdTitleInput.value.trim() || undefined,
          forceDeterministic,
        },
      });
    }

    if (response.cached) {
      addPipelineAlert('warning', 'Loaded cached match report for this exact resume and job description.');
    }
    renderReport(response.report, { cached: response.cached });
    await loadSavedResumes();
    savedResumeSelect.value = response.report.resumeId;
  } catch (err) {
    addPipelineAlert('error', err.details?.[0]?.message || err.message);
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtnLabel.textContent = 'Analyze Match';
  }
}

// Event listeners
toggleModeBtn.addEventListener('click', () => {
  hideResumeError();
  switchInputMode(state.inputMode === 'file' ? 'text' : 'file');
});

fallbackPasteBtn.addEventListener('click', () => {
  hideResumeError();
  switchInputMode('text');
});

clearFileBtn.addEventListener('click', () => {
  fileInput.value = '';
  setSelectedFile(null);
});

fileInput.addEventListener('change', (e) => {
  setSelectedFile(e.target.files?.[0] || null);
});

dropzoneArea.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzoneArea.classList.add('bg-light-surface-container');
});

dropzoneArea.addEventListener('dragleave', () => {
  dropzoneArea.classList.remove('bg-light-surface-container');
});

dropzoneArea.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzoneArea.classList.remove('bg-light-surface-container');
  setSelectedFile(e.dataTransfer?.files?.[0] || null);
});

jdTextarea.addEventListener('input', () => {
  jdCharCount.textContent = `${jdTextarea.value.length} chars`;
});

loadSampleBtn.addEventListener('click', () => {
  switchInputMode('text');
  savedResumeSelect.value = '';
  resumeRawText.value = `Maya Lin — Senior Backend Engineer
Skills:
Go, Python, PostgreSQL, Redis, Docker, k8s, AWS ECS, Git

Experience:
Senior Backend Engineer | CloudScale | Jan 2021 - Present
- Led microservice migration from monolith to Go and PostgreSQL, reducing p95 latency by 38%.
- Built automated deployment pipelines on GitHub and json api endpoints serving 40k req/min.
- Managed containerized k8s clusters on AWS ECS.`;

  jdTitleInput.value = 'Senior Platform Engineer';
  jdTextarea.value = `Senior Platform Engineer — Cloud Infrastructure
Requirements:
- 4+ years of experience with Go or Python, Kubernetes, Terraform, PostgreSQL, AWS, REST APIs, and CI/CD
- Experience with Observability (Prometheus/Grafana) and Docker
Nice to Have:
- Kafka, GraphQL, OpenTelemetry`;
  jdCharCount.textContent = `${jdTextarea.value.length} chars`;
});

analyzeBtn.addEventListener('click', runAnalysis);

// Initialize
async function init() {
  wireSignOut();
  const user = await requireSession();
  if (!user) return;
  userNameLabel.textContent = user.name || user.email;

  try {
    const health = await apiFetch('/health', { auth: false });
    const storage = health.storage?.driver === 'mongo' ? 'mongo' : 'memory';
    const mode = health.matchingEngine?.llmConfigured ? 'hybrid' : 'deterministic';
    engineStatusLabel.textContent = `${storage} · ${mode}`;
  } catch {
    engineStatusLabel.textContent = 'offline';
  }

  await loadSavedResumes();

  const params = new URLSearchParams(window.location.search);
  const reportId = params.get('reportId') || getLastIds().reportId;
  if (reportId) {
    try {
      const { report } = await apiFetch(`/matches/${encodeURIComponent(reportId)}`);
      renderReport(report, { cached: true });
    } catch {
      // Ignore stale report IDs after in-memory restart
    }
  }
}

init();
