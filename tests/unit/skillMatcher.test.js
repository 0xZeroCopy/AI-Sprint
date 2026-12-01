import assert from 'node:assert/strict';
import test from 'node:test';
import { extractSkills } from '../../src/domain/skillMatcher.js';

test('extractSkills matches special symbol skills like C++, C#, .NET, and Node.js', () => {
  const text = 'Built services with Node.js, C++, C#, and .NET Core backed by Postgres.';
  const ids = new Set(extractSkills(text).map((s) => s.id));

  assert.equal(ids.has('nodejs'), true);
  assert.equal(ids.has('cpp'), true);
  assert.equal(ids.has('csharp'), true);
  assert.equal(ids.has('dotnet'), true);
  assert.equal(ids.has('postgresql'), true);

  const fileNameText = 'Edited server.js and style.css files.';
  const fileIds = new Set(extractSkills(fileNameText).map((s) => s.id));
  assert.equal(fileIds.has('javascript'), false);
});

test('extractSkills prevents false positives on ambiguous tokens like Go and C', () => {
  const nonTechText = 'We go to great lengths for C-level stakeholders going forward.';
  const nonTechIds = new Set(extractSkills(nonTechText).map((s) => s.id));
  assert.equal(nonTechIds.has('go'), false);
  assert.equal(nonTechIds.has('c_lang'), false);

  const techText = 'Languages: Go, Python, C, C++, Rust.';
  const techIds = new Set(extractSkills(techText).map((s) => s.id));
  assert.equal(techIds.has('go'), true);
  assert.equal(techIds.has('c_lang'), true);
});

test('extractSkills detects implicit signals when enabled', () => {
  const text = 'Built automated deployment pipelines and http endpoints for internal tools.';
  const skills = extractSkills(text, { includeImplicit: true });
  const byId = new Map(skills.map((s) => [s.id, s]));

  assert.equal(byId.get('cicd')?.implicitOnly, true);
  assert.equal(byId.get('rest_api')?.implicitOnly, true);
});
