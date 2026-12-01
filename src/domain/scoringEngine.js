const EVIDENCE_CREDIT = {
  strong: 1.0,
  listed: 0.8,
  implicit: 0.65,
  semantic: 0.65,
};

function computeSkillCoverage(jdSkills, resumeSkillMap, semanticBridgeMap) {
  if (jdSkills.length === 0) {
    return { score: null, matched: [], missing: [] };
  }

  let totalWeight = 0;
  let earnedWeight = 0;
  const matched = [];
  const missing = [];

  for (const req of jdSkills) {
    const prominenceWeight =
      1 + 0.25 * Math.min((req.occurrences || 1) - 1, 3) + (req.inTitle ? 0.5 : 0);
    totalWeight += prominenceWeight;

    const resumeSkill = resumeSkillMap.get(req.id);
    const bridge = semanticBridgeMap.get(req.id);

    if (resumeSkill && !resumeSkill.implicitOnly) {
      const credit = EVIDENCE_CREDIT[resumeSkill.evidenceStrength] ?? 0.8;
      earnedWeight += prominenceWeight * credit;
      matched.push({
        id: req.id,
        name: req.name,
        category: req.category,
        tier: req.tier,
        matchType: resumeSkill.evidenceStrength,
        resumeSections: resumeSkill.sections,
        matchedAliases: resumeSkill.matchedAliases || [],
        credit,
      });
    } else if (resumeSkill?.implicitOnly) {
      // Partial credit for implicit evidence, but still surfaced for explicit addition.
      earnedWeight += prominenceWeight * EVIDENCE_CREDIT.implicit;
      missing.push({
        ...req,
        implicitMatch: true,
        implicitEvidence: resumeSkill.implicitMatches,
        semanticBridge: bridge || null,
      });
    } else if (bridge) {
      earnedWeight += prominenceWeight * EVIDENCE_CREDIT.semantic;
      matched.push({
        id: req.id,
        name: req.name,
        category: req.category,
        tier: req.tier,
        matchType: 'semantic',
        resumeSections: ['semantic_bridge'],
        evidence: bridge.evidence,
        credit: EVIDENCE_CREDIT.semantic,
      });
    } else {
      missing.push({
        ...req,
        implicitMatch: false,
        implicitEvidence: [],
        semanticBridge: null,
      });
    }
  }

  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  return { score, matched, missing };
}

function computeExperienceScore(resumeExp, jdExp, jdSeniority, resumeText) {
  const resumeYears = resumeExp?.estimatedYears;
  const minYears = jdExp?.minYears;

  if (minYears != null && resumeYears != null) {
    if (resumeYears >= minYears) {
      return {
        score: 100,
        status: 'meets_or_exceeds',
        detail: `Estimated ${resumeYears} yrs meets target ${minYears}+ yrs`,
      };
    }
    const ratio = resumeYears / Math.max(minYears, 1);
    const score = Math.max(25, Math.round(ratio * 100));
    return {
      score,
      status: 'below_target',
      detail: `Estimated ${resumeYears} yrs vs target ${minYears}+ yrs`,
    };
  }

  if (jdSeniority && jdSeniority !== 'unspecified') {
    const lower = resumeText.toLowerCase();
    const hasSeniorSignals = /\b(senior|lead|staff|principal|architect|mentored|owned)\b/.test(lower);
    if (jdSeniority === 'junior') {
      return { score: 85, status: 'aligned', detail: 'Junior/entry-level role alignment' };
    }
    if ((jdSeniority === 'senior' || jdSeniority === 'lead') && hasSeniorSignals) {
      return { score: 85, status: 'aligned', detail: 'Resume language reflects senior ownership' };
    }
    return {
      score: 65,
      status: 'uncertain',
      detail: 'Could not verify exact years against JD seniority; neutral estimate applied',
    };
  }

  return {
    score: 75,
    status: 'not_specified',
    detail: 'Experience years not explicitly specified in JD or resume',
  };
}

function computeDomainRelevance(jdKeywords, parsedResume) {
  if (!jdKeywords.length) {
    return { score: 70, matchedKeywords: [], totalKeywords: 0 };
  }

  const expAndProjects = `${parsedResume.sections.experience}\n${parsedResume.sections.projects}`.toLowerCase();
  const fullLower = parsedResume.normalizedText.toLowerCase();

  let totalWeight = 0;
  let earnedWeight = 0;
  const matchedKeywords = [];

  for (const { keyword, count } of jdKeywords) {
    const weight = 1 + Math.min(count - 1, 3) * 0.3;
    totalWeight += weight;

    if (expAndProjects.includes(keyword)) {
      earnedWeight += weight;
      matchedKeywords.push(keyword);
    } else if (fullLower.includes(keyword)) {
      earnedWeight += weight * 0.75;
      matchedKeywords.push(keyword);
    }
  }

  const score = totalWeight > 0 ? Math.min(100, Math.round((earnedWeight / totalWeight) * 100)) : 70;
  return { score, matchedKeywords: matchedKeywords.slice(0, 15), totalKeywords: jdKeywords.length };
}

/**
 * Calculates transparent, re-normalized sub-scores and overall match percentage (0-100).
 */
export function calculateMatchScores({ parsedResume, analyzedJd, semanticBridges = [] }) {
  const resumeSkillMap = new Map(parsedResume.skills.map((s) => [s.id, s]));
  const semanticBridgeMap = new Map(semanticBridges.map((b) => [b.skillId, b]));

  const requiredCov = computeSkillCoverage(
    analyzedJd.requiredSkills,
    resumeSkillMap,
    semanticBridgeMap
  );
  const preferredCov = computeSkillCoverage(
    analyzedJd.preferredSkills,
    resumeSkillMap,
    semanticBridgeMap
  );
  const experience = computeExperienceScore(
    parsedResume.experience,
    analyzedJd.experience,
    analyzedJd.seniority,
    parsedResume.normalizedText
  );
  const relevance = computeDomainRelevance(analyzedJd.domainKeywords, parsedResume);

  const components = [
    { key: 'requiredSkills', weight: 0.45, score: requiredCov.score },
    { key: 'preferredSkills', weight: 0.15, score: preferredCov.score },
    { key: 'experience', weight: 0.2, score: experience.score },
    { key: 'domainRelevance', weight: 0.2, score: relevance.score },
  ].filter((c) => c.score !== null);

  const activeWeightSum = components.reduce((sum, c) => sum + c.weight, 0);
  const overallScore =
    activeWeightSum > 0
      ? Math.round(
          components.reduce((sum, c) => sum + (c.score * c.weight) / activeWeightSum, 0)
        )
      : 0;

  return {
    overallScore,
    breakdown: {
      requiredSkills: {
        score: requiredCov.score ?? 100,
        weight: 45,
        matchedCount: requiredCov.matched.length,
        totalCount: analyzedJd.requiredSkills.length,
      },
      preferredSkills: {
        score: preferredCov.score,
        weight: preferredCov.score === null ? 0 : 15,
        matchedCount: preferredCov.matched.length,
        totalCount: analyzedJd.preferredSkills.length,
      },
      experience: {
        score: experience.score,
        weight: 20,
        ...experience,
      },
      domainRelevance: {
        score: relevance.score,
        weight: 20,
        matchedKeywordCount: relevance.matchedKeywords.length,
        totalKeywordCount: relevance.totalKeywords,
        matchedKeywords: relevance.matchedKeywords,
      },
    },
    matchedSkills: [...requiredCov.matched, ...preferredCov.matched],
    rawMissingSkills: [...requiredCov.missing, ...preferredCov.missing],
  };
}
