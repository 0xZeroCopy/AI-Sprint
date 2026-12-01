import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeJobDescription } from '../../src/domain/jdAnalyzer.js';

test('analyzeJobDescription separates required vs preferred skills and extracts experience', () => {
  const jd = `
Senior Node.js Backend Engineer
About the Role:
We need an engineer with 4+ years of experience building scalable services.

Requirements:
- Strong proficiency in Node.js, Express, and PostgreSQL
- Experience designing REST APIs and JWT authentication

Nice to Have:
- Experience with Kubernetes and GraphQL
`;

  const analyzed = analyzeJobDescription(jd);
  const reqIds = new Set(analyzed.requiredSkills.map((s) => s.id));
  const prefIds = new Set(analyzed.preferredSkills.map((s) => s.id));

  assert.equal(analyzed.seniority, 'senior');
  assert.equal(analyzed.experience.minYears, 4);
  assert.equal(reqIds.has('nodejs'), true);
  assert.equal(reqIds.has('postgresql'), true);
  assert.equal(prefIds.has('kubernetes'), true);
  assert.equal(prefIds.has('graphql'), true);

  const nodeReq = analyzed.requiredSkills.find((s) => s.id === 'nodejs');
  assert.equal(nodeReq?.inTitle, true);
});
