import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeJobDescription } from '../../src/domain/jdAnalyzer.js';
import { prioritizeMissingSkills } from '../../src/domain/priorityEngine.js';
import { parseResumeText } from '../../src/domain/resumeParser.js';
import { calculateMatchScores } from '../../src/domain/scoringEngine.js';

test('scoringEngine and priorityEngine rank implicit and adjacent required skills first', () => {
  const resume = parseResumeText(`
Alex Smith
Skills:
JavaScript, React, Express, MongoDB

Work Experience:
Backend Developer | Jan 2021 - Jan 2024
- Built json api endpoints in Express and JavaScript.
- Configured automated deployment pipelines on GitHub.
`);

  const jd = analyzeJobDescription(`
Senior Node.js & TypeScript Backend Engineer
Requirements:
- 3+ years of experience with Node.js, TypeScript, REST APIs, and CI/CD
- PostgreSQL database design and Docker containerization
Nice to Have:
- Terraform
`);

  const scores = calculateMatchScores({ parsedResume: resume, analyzedJd: jd });
  const { missingSkills, recommendations } = prioritizeMissingSkills({
    rawMissingSkills: scores.rawMissingSkills,
    parsedResume: resume,
  });

  assert.equal(scores.overallScore >= 15 && scores.overallScore < 60, true);
  assert.equal(recommendations.length, missingSkills.length);

  const topTwoIds = recommendations.slice(0, 3).map((r) => r.skillId);
  // REST APIs / CI/CD were implicitly demonstrated so they should be flagged to add immediately
  assert.equal(topTwoIds.includes('rest_api') || topTwoIds.includes('cicd'), true);

  const terraform = missingSkills.find((s) => s.id === 'terraform');
  const typescript = missingSkills.find((s) => s.id === 'typescript');
  assert.equal(typescript.priorityScore > terraform.priorityScore, true);
});

test('scoringEngine re-normalizes active weights when JD has no preferred skills', () => {
  const resume = parseResumeText(`
Skills: Node.js, PostgreSQL, Docker
Experience:
Software Engineer | Jan 2020 - Jan 2024
- Engineered Node.js services with PostgreSQL and Docker for scalable systems.
`);
  const jd = analyzeJobDescription(`
Backend Engineer
Requirements:
- 3+ years with Node.js, PostgreSQL, and Docker
`);

  const scores = calculateMatchScores({ parsedResume: resume, analyzedJd: jd });
  assert.equal(scores.breakdown.preferredSkills.score, null);
  assert.equal(scores.overallScore >= 85, true);
});
