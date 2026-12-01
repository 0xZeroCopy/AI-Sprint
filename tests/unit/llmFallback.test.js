import assert from 'node:assert/strict';
import test from 'node:test';
import { createLlmAdapter } from '../../src/domain/llmAdapter.js';

test('llmAdapter falls back cleanly when unconfigured or network fails', async () => {
  const unconfigured = createLlmAdapter({ provider: 'none', apiKey: '' });
  const res1 = await unconfigured.analyzeSemanticGaps({
    resumeText: 'Node.js dev',
    jdText: 'Need Kubernetes',
    missingSkills: [{ id: 'kubernetes', name: 'Kubernetes' }],
  });
  assert.equal(res1.used, false);
  assert.equal(res1.mode, 'deterministic');

  const failingAdapter = createLlmAdapter(
    { provider: 'openai', apiKey: 'test-key', baseUrl: 'https://example.com', model: 'gpt-4o-mini', timeoutMs: 1000 },
    {
      fetchImpl: async () => {
        throw new Error('Network unreachable');
      },
    }
  );
  const res2 = await failingAdapter.analyzeSemanticGaps({
    resumeText: 'Node.js dev',
    jdText: 'Need Kubernetes',
    missingSkills: [{ id: 'kubernetes', name: 'Kubernetes' }],
  });
  assert.equal(res2.used, false);
  assert.equal(res2.mode, 'deterministic');
  assert.equal(res2.fallbackReason, 'Network unreachable');
});

test('llmAdapter accepts valid semantic bridges and strips hallucinated skill IDs', async () => {
  const adapter = createLlmAdapter(
    { provider: 'openai', apiKey: 'test-key', baseUrl: 'https://example.com', model: 'gpt-4o-mini', timeoutMs: 1000 },
    {
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  semanticBridges: [
                    { skillId: 'cicd', confidence: 0.85, evidence: 'Automated GitHub release workflow' },
                    { skillId: 'hallucinated_skill', confidence: 0.99, evidence: 'Fake' },
                  ],
                  tailoredAdvice: [
                    { skillId: 'kubernetes', suggestion: 'Add a k8s deployment manifest project.' },
                  ],
                }),
              },
            },
          ],
        }),
      }),
    }
  );

  const res = await adapter.analyzeSemanticGaps({
    resumeText: 'Built automated GitHub release workflow.',
    jdText: 'Need CI/CD and Kubernetes.',
    missingSkills: [
      { id: 'cicd', name: 'CI/CD' },
      { id: 'kubernetes', name: 'Kubernetes' },
    ],
  });

  assert.equal(res.used, true);
  assert.equal(res.mode, 'hybrid');
  assert.equal(res.semanticBridges.length, 1);
  assert.equal(res.semanticBridges[0].skillId, 'cicd');
  assert.equal(res.tailoredAdvice.length, 1);
});
