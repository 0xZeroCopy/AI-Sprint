import { findAdjacentOwnedSkills } from './skillMatcher.js';

function classifyActionBucket(skill, priorityScore) {
  if (skill.implicitMatch) return 'add_immediately';
  if (priorityScore >= 65) return 'high_priority';
  if (priorityScore >= 40) return 'medium_priority';
  return 'low_priority';
}

function buildSuggestion(skill, adjacentOwned, llmAdvice) {
  if (llmAdvice) return llmAdvice;

  if (skill.implicitMatch) {
    const clue = skill.implicitEvidence?.[0] || 'experience bullets';
    return `You already implied "${skill.name}" via "${clue}". Add "${skill.name}" explicitly to your Skills section and experience bullets so ATS and reviewers catch it immediately.`;
  }

  if (adjacentOwned.length > 0) {
    const adjText = adjacentOwned.slice(0, 2).join(' and ');
    if (skill.tier === 'required') {
      return `High-ROI gap: required by the role and directly adjacent to your ${adjText} background. Add a small project or bullet demonstrating ${skill.name} first.`;
    }
    return `Quick win: preferred by the role and builds naturally on your ${adjText} experience.`;
  }

  if (skill.tier === 'required') {
    return skill.inTitle
      ? `Core requirement highlighted in the job title. Prioritize learning or showcasing ${skill.name} with concrete project evidence.`
      : `Required skill missing from your resume. Prioritize gaining hands-on proof with ${skill.name}.`;
  }

  return `Nice-to-have skill in the job description. Add after covering all required gaps.`;
}

/**
 * Ranks missing skills by impact and quick-win potential ("which ones to add first")
 * and pairs each with actionable advice.
 */
export function prioritizeMissingSkills({
  rawMissingSkills,
  parsedResume,
  tailoredAdvice = [],
}) {
  const ownedExplicitIds = parsedResume.skills
    .filter((s) => !s.implicitOnly)
    .map((s) => s.id);
  const adviceMap = new Map(tailoredAdvice.map((a) => [a.skillId, a.suggestion]));

  const ranked = rawMissingSkills.map((skill) => {
    const adjacentOwned = findAdjacentOwnedSkills(skill.id, ownedExplicitIds);

    const tierPoints = skill.tier === 'required' ? 45 : 20;
    const titlePoints = skill.inTitle ? 15 : 0;
    const frequencyPoints = Math.min((skill.occurrences || 1) * 5, 15);
    const implicitBonus = skill.implicitMatch ? 20 : 0;
    const adjacencyBonus = Math.min(adjacentOwned.length * 5, 15);

    const priorityScore = Math.min(
      100,
      tierPoints + titlePoints + frequencyPoints + implicitBonus + adjacencyBonus
    );
    const priorityBucket = classifyActionBucket(skill, priorityScore);

    const reasons = [];
    if (skill.implicitMatch) reasons.push('Implicitly demonstrated in resume');
    reasons.push(skill.tier === 'required' ? 'Required skill' : 'Preferred / nice-to-have');
    if (skill.inTitle) reasons.push('Mentioned in job title');
    if (skill.occurrences > 1) reasons.push(`Mentioned ${skill.occurrences}x in JD`);
    if (adjacentOwned.length > 0) {
      reasons.push(`Adjacent to your ${adjacentOwned.slice(0, 2).join(', ')} skills`);
    }

    return {
      id: skill.id,
      name: skill.name,
      category: skill.category,
      tier: skill.tier,
      priorityScore,
      priorityBucket,
      implicitMatch: Boolean(skill.implicitMatch),
      adjacentOwnedSkills: adjacentOwned,
      reasons,
      suggestion: buildSuggestion(skill, adjacentOwned, adviceMap.get(skill.id)),
    };
  });

  ranked.sort((a, b) => b.priorityScore - a.priorityScore || a.name.localeCompare(b.name));

  const addFirstOrder = ranked.map((item, idx) => ({
    rank: idx + 1,
    skillId: item.id,
    skillName: item.name,
    bucket: item.priorityBucket,
    priorityScore: item.priorityScore,
    action: item.suggestion,
  }));

  return {
    missingSkills: ranked,
    recommendations: addFirstOrder,
  };
}
