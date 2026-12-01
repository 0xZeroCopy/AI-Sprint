import assert from 'node:assert/strict';
import test from 'node:test';
import {
  estimateYearsOfExperience,
  normalizeResumeText,
  parseResumeText,
} from '../../src/domain/resumeParser.js';

test('normalizeResumeText heals hyphenated wraps and normalizes bullets', () => {
  const raw = 'Built micro-\nservices\n• Improved API latency';
  const normalized = normalizeResumeText(raw);
  assert.equal(normalized.includes('microservices'), true);
  assert.equal(normalized.includes('- Improved API latency'), true);
});

test('parseResumeText assigns strong evidence for Experience/Projects vs listed in Skills', () => {
  const resume = `
Jane Doe
Toolbox:
TypeScript, Redis, GraphQL

Work History:
Backend Engineer | Acme Corp | Jan 2021 - Dec 2023
- Built REST APIs with Node.js and PostgreSQL serving 50k daily users.
`;

  const parsed = parseResumeText(resume);
  const byId = new Map(parsed.skills.map((s) => [s.id, s]));

  assert.equal(byId.get('nodejs')?.evidenceStrength, 'strong');
  assert.equal(byId.get('postgresql')?.evidenceStrength, 'strong');
  assert.equal(byId.get('redis')?.evidenceStrength, 'listed');
  assert.equal(byId.get('typescript')?.evidenceStrength, 'listed');
});

test('estimateYearsOfExperience merges overlapping job intervals without double counting', () => {
  const sections = {
    experience: `
Software Engineer | Jan 2020 - Jan 2023
Part-time Consultant | Jun 2021 - Jun 2022
`,
  };
  const result = estimateYearsOfExperience(sections, sections.experience, new Date('2026-01-01'));
  assert.equal(result.estimatedYears, 3);
  assert.equal(result.intervalCount, 1);
  assert.equal(result.confidence, 'high');
});
