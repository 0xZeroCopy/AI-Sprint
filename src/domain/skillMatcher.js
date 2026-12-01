import { SKILL_BY_ID, SKILL_TAXONOMY } from './skillTaxonomy.js';

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a boundary-safe regex that works properly even for symbols like C++, C#, .NET, Node.js.
 */
function buildBoundaryRegex(alias, caseSensitive = false) {
  const escaped = escapeRegex(alias).replace(/\s+/g, '\\s+');
  const flags = caseSensitive ? 'g' : 'gi';
  return new RegExp(
    `(?<![a-zA-Z0-9_+#.])${escaped}(?![a-zA-Z0-9_+#]|\\.[a-zA-Z0-9_])`,
    flags
  );
}

/**
 * Guards ambiguous 1-2 character skill tokens ("Go", "C") against false positives.
 */
function isValidAmbiguousMatch(skillId, alias, text, matchIndex) {
  const matchedText = text.slice(matchIndex, matchIndex + alias.length);
  const before = text.slice(Math.max(0, matchIndex - 30), matchIndex);
  const after = text.slice(matchIndex + alias.length, matchIndex + alias.length + 30);

  if (skillId === 'go' && alias.toLowerCase() === 'go') {
    if (matchedText !== 'Go' && matchedText !== 'GO') return false;
    const sentenceStart = /(^|[.!?]\s*|\n\s*)$/.test(before);
    const nonTechFollow = /^\s+(to|for|with|from|into|through|beyond|over|up|on|back)\b/i.test(after);
    if (nonTechFollow) return false;
    const hasTechContext =
      /(skills?|languages?|stack|backend|golang|python|java|rust|node|c\+\+|developer|engineer|written in|using|experience with|[,/|])/i.test(
        before + ' ' + after
      );
    return !sentenceStart || hasTechContext;
  }

  if (skillId === 'c_lang' && alias.toLowerCase() === 'c') {
    if (matchedText !== 'C') return false;
    const hasTechContext =
      /(skills?|languages?|programming|c\+\+|python|java|rust|linux|embedded|[,/|])/i.test(
        before + ' ' + after
      );
    return hasTechContext && !/c-level/i.test(matchedText + after);
  }

  return true;
}

function extractSnippet(text, index, length) {
  const start = Math.max(0, index - 35);
  const end = Math.min(text.length, index + length + 35);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

/**
 * Extracts canonical skills from arbitrary text with alias tracking, frequency counts,
 * and optional implicit-signal detection.
 */
export function extractSkills(text, { includeImplicit = false } = {}) {
  const source = String(text ?? '');
  if (!source.trim()) return [];

  const results = [];

  for (const skill of SKILL_TAXONOMY) {
    let occurrences = 0;
    const matchedAliases = new Set();
    const evidenceSnippets = [];

    for (const alias of skill.aliases) {
      const isAmbiguous = skill.ambiguousAliases?.includes(alias.toLowerCase());
      const regex = buildBoundaryRegex(alias, false);

      let match;
      while ((match = regex.exec(source)) !== null) {
        if (isAmbiguous && !isValidAmbiguousMatch(skill.id, alias, source, match.index)) {
          continue;
        }
        occurrences += 1;
        matchedAliases.add(alias);
        if (evidenceSnippets.length < 2) {
          evidenceSnippets.push(extractSnippet(source, match.index, match[0].length));
        }
      }
    }

    let implicitOnly = false;
    const implicitMatches = [];
    if (includeImplicit && occurrences === 0 && skill.implicitSignals?.length) {
      for (const pattern of skill.implicitSignals) {
        const m = source.match(pattern);
        if (m) {
          implicitOnly = true;
          implicitMatches.push(m[0]);
        }
      }
    }

    if (occurrences > 0 || implicitOnly) {
      results.push({
        id: skill.id,
        name: skill.name,
        category: skill.category,
        occurrences,
        matchedAliases: Array.from(matchedAliases),
        evidenceSnippets,
        implicitOnly,
        implicitMatches,
      });
    }
  }

  return results;
}

/**
 * Checks whether a candidate skill shares adjacency with any skill the candidate already possesses.
 */
export function findAdjacentOwnedSkills(targetSkillId, ownedSkillIds) {
  const skill = SKILL_BY_ID.get(targetSkillId);
  if (!skill) return [];
  const ownedSet = new Set(ownedSkillIds);
  return (skill.adjacent || [])
    .filter((adjId) => ownedSet.has(adjId))
    .map((adjId) => SKILL_BY_ID.get(adjId)?.name)
    .filter(Boolean);
}
