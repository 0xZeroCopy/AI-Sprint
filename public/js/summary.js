import { apiFetch, escapeHtml, getLastIds, requireSession, setLastIds, wireSignOut } from './api.js';

const resumeSelector = document.getElementById('resume-selector');
const summaryBadgeText = document.getElementById('summary-badge-text');
const summaryFileMeta = document.getElementById('summary-file-meta');
const summaryEmpty = document.getElementById('summary-empty');
const summaryGrid = document.getElementById('summary-grid');
const summaryExpPill = document.getElementById('summary-exp-pill');
const executiveSummaryText = document.getElementById('executive-summary-text');
const statExperience = document.getElementById('stat-experience');
const statSkillCount = document.getElementById('stat-skill-count');
const statWordCount = document.getElementById('stat-word-count');
const summaryBullets = document.getElementById('summary-bullets');
const sectionsCountLabel = document.getElementById('sections-count-label');
const parsedSectionsList = document.getElementById('parsed-sections-list');
const normalizedSkillsList = document.getElementById('normalized-skills-list');
const copyBtn = document.getElementById('copy-summary-btn');
const copyLabel = document.getElementById('copy-summary-label');

function renderResumeSummary(resume) {
  setLastIds({ resumeId: resume.id });
  summaryEmpty.classList.add('hidden');
  summaryGrid.classList.remove('hidden');
  summaryGrid.classList.add('grid');

  const sectionsCount = resume.detectedSections?.length || 0;
  summaryBadgeText.textContent = `Parsed · ${sectionsCount} sections`;
  summaryFileMeta.innerHTML = `Structured synthesis of <span class="font-mono text-mono-sm text-light-on-surface">${escapeHtml(
    resume.filename
  )}</span> · <span class="font-mono text-mono-sm">hash:${escapeHtml(
    (resume.contentHash || '').slice(0, 6)
  )}</span>`;

  const expYears = resume.experience?.estimatedYears;
  const expText = expYears != null ? `${expYears} yrs (${resume.experience.confidence})` : 'Unspecified';
  summaryExpPill.textContent = expText;
  statExperience.textContent = expYears != null ? `${expYears} yrs` : 'N/A';

  const explicitSkills = (resume.skills || []).filter((s) => !s.implicitOnly);
  statSkillCount.textContent = `${explicitSkills.length}`;
  statWordCount.textContent = `${resume.wordCount ?? 0}`;

  const sections = resume.sections || {};
  const topSkillNames = explicitSkills
    .slice(0, 6)
    .map((s) => s.name)
    .join(', ');
  const summarySection = sections.summary?.trim();

  executiveSummaryText.textContent =
    summarySection ||
    `Parsed candidate profile from ${resume.filename} (${resume.wordCount || 0} words)${
      expYears != null ? ` with an estimated ${expYears} years of experience` : ''
    }. Core detected technologies: ${topSkillNames || 'None detected in taxonomy'}.`;

  // Extract bullet lines from experience and projects
  const combinedWork = [sections.experience, sections.projects].filter(Boolean).join('\n');
  const lines = combinedWork
    .split('\n')
    .map((l) => l.replace(/^[-*]\s*/, '').trim())
    .filter((l) => l.length > 20)
    .slice(0, 5);

  if (lines.length === 0) {
    summaryBullets.innerHTML = `<li class="p-gutter-md rounded-md bg-light-surface-container-low font-body text-body-sm text-light-on-surface-variant">No bullet highlights separated in Experience/Projects; full-document skill scan was used.</li>`;
  } else {
    summaryBullets.innerHTML = lines
      .map(
        (line) => `
      <li class="flex items-start gap-gutter-sm p-gutter-md rounded-md bg-light-surface-container-low">
        <span class="material-symbols-outlined text-[18px] text-light-primary mt-0.5 shrink-0" aria-hidden="true">check_circle</span>
        <span class="font-body text-body-md text-light-on-surface">${escapeHtml(line)}</span>
      </li>`
      )
      .join('');
  }

  sectionsCountLabel.textContent = `${sectionsCount} detected`;
  const sectionLabels = {
    header: 'Header / Contact',
    summary: 'Summary',
    skills: 'Technical Skills',
    experience: 'Experience',
    projects: 'Projects',
    education: 'Education',
    certifications: 'Certifications',
  };

  parsedSectionsList.innerHTML = (resume.detectedSections || [])
    .map((secKey) => {
      const content = sections[secKey] || '';
      const words = content.split(/\s+/).filter(Boolean).length;
      return `
      <div class="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-low">
        <span class="font-label text-label-lg text-light-on-surface">${escapeHtml(
          sectionLabels[secKey] || secKey
        )}</span>
        <span class="font-mono text-mono-sm text-light-primary tabular-nums">${words} words</span>
      </div>`;
    })
    .join('');

  normalizedSkillsList.innerHTML = (resume.skills || [])
    .map((skill) => {
      const aliasDiff = (skill.matchedAliases || []).find(
        (a) => a.toLowerCase() !== skill.name.toLowerCase()
      );
      if (aliasDiff) {
        return `
        <span class="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container">
          <span class="font-mono text-mono-sm">${escapeHtml(aliasDiff)} → ${escapeHtml(skill.name)}</span>
        </span>`;
      }
      const badgeCls =
        skill.evidenceStrength === 'strong'
          ? 'bg-success-container text-on-success-container'
          : skill.evidenceStrength === 'implicit'
            ? 'bg-warning-container text-on-warning-container'
            : 'bg-light-surface-container text-light-on-surface';
      return `
      <span class="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full ${badgeCls}">
        <span class="font-label text-label-sm">${escapeHtml(skill.name)}</span>
        <span class="font-mono text-mono-sm opacity-75">· ${escapeHtml(skill.evidenceStrength)}</span>
      </span>`;
    })
    .join('');
}

copyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(executiveSummaryText.textContent);
    copyLabel.textContent = 'Copied';
    setTimeout(() => {
      copyLabel.textContent = 'Copy Summary';
    }, 1800);
  } catch {
    copyLabel.textContent = 'Copy Failed';
  }
});

resumeSelector.addEventListener('change', async () => {
  if (!resumeSelector.value) return;
  const { resume } = await apiFetch(`/resumes/${encodeURIComponent(resumeSelector.value)}`);
  renderResumeSummary(resume);
});

async function init() {
  wireSignOut();
  const user = await requireSession();
  if (!user) return;

  const { items } = await apiFetch('/resumes?limit=25');
  if (!items || items.length === 0) {
    summaryBadgeText.textContent = 'No resumes';
    summaryEmpty.classList.remove('hidden');
    summaryEmpty.classList.add('flex');
    return;
  }

  resumeSelector.classList.remove('hidden');
  resumeSelector.innerHTML = items
    .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.filename)}</option>`)
    .join('');

  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get('resumeId') || getLastIds().resumeId || items[0].id;
  const targetId = items.some((i) => i.id === requestedId) ? requestedId : items[0].id;
  resumeSelector.value = targetId;

  const { resume } = await apiFetch(`/resumes/${encodeURIComponent(targetId)}`);
  renderResumeSummary(resume);
}

init();
