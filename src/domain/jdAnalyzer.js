import { ValidationError } from '../utils/errors.js';
import { extractSkills } from './skillMatcher.js';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'will', 'have', 'has',
  'are', 'you', 'our', 'work', 'team', 'years', 'year', 'experience', 'using', 'build',
  'building', 'strong', 'ability', 'knowledge', 'skills', 'required', 'preferred',
  'including', 'such', 'role', 'candidate', 'develop', 'developing', 'development',
  'software', 'engineer', 'engineering', 'solutions', 'systems', 'design', 'good',
  'excellent', 'must', 'nice', 'plus', 'bonus', 'working', 'environment', 'applications',
]);

const PREFERRED_HEADER_RE =
  /^(preferred|nice to have|bonus|plus|good to have|desired|optional|preferred qualifications|bonus points)\b/i;
const REQUIRED_HEADER_RE =
  /^(requirements|required|required skills|qualifications|minimum qualifications|must have|what you bring|who you are|technical requirements|essential skills)\b/i;
const RESPONSIBILITIES_HEADER_RE =
  /^(responsibilities|what you will do|what you'll do|key responsibilities|role overview|about the role|duties)\b/i;

/**
 * Extracts domain keywords for TF-style relevance matching against resume bullets.
 */
export function extractDomainKeywords(text, limit = 30) {
  const tokens = String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));

  const counts = new Map();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([keyword, count]) => ({ keyword, count }));
}

function inferSeniority(text, minYears) {
  const lower = text.toLowerCase();
  if (/\b(principal|staff|architect|lead)\b/.test(lower) || (minYears && minYears >= 7)) {
    return 'lead';
  }
  if (/\b(senior|sr\.?)\b/.test(lower) || (minYears && minYears >= 4)) {
    return 'senior';
  }
  if (/\b(mid[- ]?level|intermediate)\b/.test(lower) || (minYears && minYears >= 2)) {
    return 'mid';
  }
  if (/\b(junior|jr\.?|entry[- ]level|intern|graduate|fresher)\b/.test(lower)) {
    return 'junior';
  }
  return 'unspecified';
}

function extractRequiredYears(text) {
  const patterns = [
    /(\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)?/i,
    /(?:minimum|min|at least)\s+(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)/i,
    /(\d+(?:\.\d+)?)\s*\+\s*(?:years?|yrs?)/i,
    /(\d+(?:\.\d+)?)\s+(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|relevant\s+|industry\s+)?experience/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const minYears = Number(match[1]);
      const maxYears = match[2] ? Number(match[2]) : null;
      return { minYears, maxYears };
    }
  }
  return { minYears: null, maxYears: null };
}

/**
 * Parses raw job description text into structured required/preferred skills,
 * target experience, seniority, and domain keywords.
 */
export function analyzeJobDescription(rawText, explicitTitle = '') {
  const normalized = String(rawText ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (normalized.length < 30) {
    throw new ValidationError('Job description is too short to analyze (minimum 30 characters).');
  }

  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  const inferredTitle =
    explicitTitle?.trim() ||
    (lines[0] && lines[0].length <= 80 ? lines[0].replace(/^(job title|role|position)\s*:\s*/i, '') : 'Target Role');

  const buckets = {
    required: [],
    preferred: [],
    responsibilities: [],
    general: [],
  };

  let currentBucket = 'general';
  for (const line of lines) {
    const cleaned = line.replace(/[:\-–|]+$/g, '').trim();
    if (cleaned.length <= 60) {
      if (PREFERRED_HEADER_RE.test(cleaned)) {
        currentBucket = 'preferred';
        continue;
      }
      if (REQUIRED_HEADER_RE.test(cleaned)) {
        currentBucket = 'required';
        continue;
      }
      if (RESPONSIBILITIES_HEADER_RE.test(cleaned)) {
        currentBucket = 'responsibilities';
        continue;
      }
    }

    // Inline sentence cues inside mixed paragraphs
    if (/\b(nice to have|preferred|bonus if|plus if)\b/i.test(line)) {
      buckets.preferred.push(line);
    } else if (/\b(must have|required|strong proficiency|minimum of)\b/i.test(line)) {
      buckets.required.push(line);
    } else {
      buckets[currentBucket].push(line);
    }
  }

  const allSkills = extractSkills(normalized);
  const titleSkills = new Set(extractSkills(inferredTitle).map((s) => s.id));
  const reqBucketSkills = new Set(
    extractSkills([...buckets.required, ...buckets.responsibilities, ...buckets.general].join('\n')).map(
      (s) => s.id
    )
  );
  const prefBucketSkills = new Set(extractSkills(buckets.preferred.join('\n')).map((s) => s.id));

  const requiredSkills = [];
  const preferredSkills = [];

  for (const skill of allSkills) {
    const inTitle = titleSkills.has(skill.id);
    const inPreferredOnly = prefBucketSkills.has(skill.id) && !reqBucketSkills.has(skill.id) && !inTitle;

    const entry = {
      ...skill,
      inTitle,
      tier: inPreferredOnly ? 'preferred' : 'required',
    };

    if (inPreferredOnly) {
      preferredSkills.push(entry);
    } else {
      requiredSkills.push(entry);
    }
  }

  const experience = extractRequiredYears(normalized);
  const seniority = inferSeniority(inferredTitle + '\n' + normalized.slice(0, 300), experience.minYears);
  const domainKeywords = extractDomainKeywords(
    [...buckets.responsibilities, ...buckets.required, ...buckets.general].join(' ') || normalized
  );

  return {
    inferredTitle,
    requiredSkills,
    preferredSkills,
    experience,
    seniority,
    domainKeywords,
    rawLength: normalized.length,
  };
}
