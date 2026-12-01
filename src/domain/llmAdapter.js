import { z } from 'zod';

const llmResponseSchema = z.object({
  semanticBridges: z
    .array(
      z.object({
        skillId: z.string(),
        confidence: z.number().min(0).max(1),
        evidence: z.string().max(300),
      })
    )
    .max(20)
    .default([]),
  tailoredAdvice: z
    .array(
      z.object({
        skillId: z.string(),
        suggestion: z.string().max(400),
      })
    )
    .max(20)
    .default([]),
});

function buildPrompt({ resumeText, jdText, missingSkills }) {
  const missingList = missingSkills.map((s) => `${s.id} (${s.name})`).join(', ');
  return [
    'You are a strict technical resume evaluator. Output ONLY valid JSON matching this schema:',
    '{"semanticBridges":[{"skillId":"string","confidence":0.0,"evidence":"string"}],"tailoredAdvice":[{"skillId":"string","suggestion":"string"}]}',
    '',
    'Task:',
    `1. Check if the resume demonstrates practical equivalent experience for any of these missing JD skill IDs: [${missingList}]. Only include bridges with confidence >= 0.65 and quote brief resume evidence.`,
    '2. Provide concise, actionable resume-improvement suggestions (max 3) for the most impactful missing skills.',
    '',
    'Resume (truncated):',
    resumeText.slice(0, 3500),
    '',
    'Job Description (truncated):',
    jdText.slice(0, 2500),
  ].join('\n');
}

function extractJsonBlock(rawText) {
  const trimmed = String(rawText ?? '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

/**
 * Optional LLM semantic enrichment layer.
 * Guarantees safe deterministic fallback on missing key, network failure, timeout, or invalid JSON.
 */
export function createLlmAdapter(llmConfig, { fetchImpl = globalThis.fetch, logger } = {}) {
  const isConfigured = llmConfig?.provider && llmConfig.provider !== 'none' && Boolean(llmConfig.apiKey);

  return {
    isConfigured,

    async analyzeSemanticGaps({ resumeText, jdText, missingSkills }) {
      if (!isConfigured || missingSkills.length === 0 || typeof fetchImpl !== 'function') {
        return {
          used: false,
          mode: 'deterministic',
          semanticBridges: [],
          tailoredAdvice: [],
          fallbackReason: !isConfigured ? 'llm_not_configured' : 'no_missing_skills',
        };
      }

      const missingIds = new Set(missingSkills.map((s) => s.id));
      const prompt = buildPrompt({ resumeText, jdText, missingSkills });

      try {
        let rawContent = '';
        const signal = AbortSignal.timeout(llmConfig.timeoutMs || 8000);

        if (llmConfig.provider === 'gemini') {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            llmConfig.model
          )}:generateContent?key=${encodeURIComponent(llmConfig.apiKey)}`;
          const res = await fetchImpl(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
            }),
            signal,
          });
          if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
          const data = await res.json();
          rawContent = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        } else {
          const url = `${llmConfig.baseUrl}/chat/completions`;
          const res = await fetchImpl(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${llmConfig.apiKey}`,
            },
            body: JSON.stringify({
              model: llmConfig.model,
              temperature: 0.1,
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: 'Return strict JSON only.' },
                { role: 'user', content: prompt },
              ],
            }),
            signal,
          });
          if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
          const data = await res.json();
          rawContent = data?.choices?.[0]?.message?.content || '';
        }

        const parsed = llmResponseSchema.safeParse(extractJsonBlock(rawContent));
        if (!parsed.success) {
          throw new Error('LLM returned JSON failing schema validation');
        }

        // Guard against hallucinated skill IDs not in the missing set.
        return {
          used: true,
          mode: 'hybrid',
          semanticBridges: parsed.data.semanticBridges.filter(
            (b) => missingIds.has(b.skillId) && b.confidence >= 0.65
          ),
          tailoredAdvice: parsed.data.tailoredAdvice.filter((a) => missingIds.has(a.skillId)),
          fallbackReason: null,
        };
      } catch (err) {
        logger?.warn({ err: err.message }, 'LLM semantic step failed; using deterministic fallback');
        return {
          used: false,
          mode: 'deterministic',
          semanticBridges: [],
          tailoredAdvice: [],
          fallbackReason: err.message || 'llm_request_failed',
        };
      }
    },
  };
}
