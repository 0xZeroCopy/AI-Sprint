import { apiFetch, escapeHtml, requireSession, wireSignOut } from './api.js';

const reportsList = document.getElementById('reports-list');
const countPill = document.getElementById('reports-count-pill');

function scoreBadgeClass(score) {
  if (score >= 75) return 'bg-success-container text-on-success-container';
  if (score >= 50) return 'bg-warning-container text-on-warning-container';
  return 'bg-light-error-container text-light-on-error-container';
}

async function init() {
  wireSignOut();
  const user = await requireSession();
  if (!user) return;

  const { items, total } = await apiFetch('/matches?limit=30');
  countPill.textContent = `${total} cached`;

  if (!items || items.length === 0) {
    reportsList.innerHTML = `
      <article class="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md">
        <span class="material-symbols-outlined text-[36px] text-light-primary" aria-hidden="true">folder_open</span>
        <p class="font-body text-body-md text-light-on-surface-variant">
          No match reports saved yet. Run a comparison in the Match Workspace to generate your first report.
        </p>
        <a href="/index.html" class="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg">New Match</a>
      </article>`;
    return;
  }

  reportsList.innerHTML = items
    .map((report) => {
      const title = report.summary?.jobTitle || 'Target Role';
      const topMissing = (report.summary?.topSkillsToAddFirst || []).join(', ') || 'None';
      const hashShort = (report.resumeHash || report.id || '').slice(0, 6);
      const badgeCls = scoreBadgeClass(report.overallScore);
      const dateStr = report.createdAt ? new Date(report.createdAt).toLocaleString() : '';

      return `
      <article class="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-wrap items-center justify-between gap-gutter-md">
        <div class="flex flex-col gap-1">
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <h2 class="font-headline text-title-md text-light-on-surface">${escapeHtml(title)}</h2>
            <span class="inline-flex items-center px-gutter-sm py-1 rounded-full ${badgeCls}">
              <span class="font-label text-label-sm tabular-nums">${report.overallScore}% fit</span>
            </span>
            <span class="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-surface-container-low text-light-on-surface-variant">
              <span class="font-mono text-mono-sm">${escapeHtml(report.engineMode)}</span>
            </span>
          </div>
          <p class="font-body text-body-sm text-light-on-surface-variant">
            <span class="font-mono text-mono-sm">hash:${escapeHtml(hashShort)}</span> · Add first: ${escapeHtml(
              topMissing
            )}${dateStr ? ` · ${escapeHtml(dateStr)}` : ''}
          </p>
        </div>
        <div class="flex items-center gap-gutter-sm">
          <a href="/summary.html?resumeId=${encodeURIComponent(
            report.resumeId
          )}" class="px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-low">
            View Summary
          </a>
          <a href="/index.html?reportId=${encodeURIComponent(
            report.id
          )}" class="px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container">
            Open Report
          </a>
        </div>
      </article>`;
    })
    .join('');
}

init();
