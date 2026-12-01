import { createRequire } from 'node:module';
import mammoth from 'mammoth';
import { ValidationError } from '../utils/errors.js';
import { extractSkills } from './skillMatcher.js';

const require = createRequire(import.meta.url);
// Import internal implementation directly to bypass pdf-parse's ESM-incompatible debug check.
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

const SECTION_PATTERNS = [
  {
    key: 'summary',
    pattern: /^(summary|professional summary|career summary|profile|about me|objective)$/i,
  },
  {
    key: 'skills',
    pattern:
      /^(skills|technical skills|core competencies|competencies|technologies|tech stack|toolbox|tools & technologies|technical proficiencies)$/i,
  },
  {
    key: 'experience',
    pattern:
      /^(experience|work experience|professional experience|employment|employment history|work history|career history)$/i,
  },
  {
    key: 'projects',
    pattern: /^(projects|key projects|personal projects|selected projects|academic projects)$/i,
  },
  {
    key: 'education',
    pattern: /^(education|academic background|academic qualifications|qualifications)$/i,
  },
  {
    key: 'certifications',
    pattern: /^(certifications|certificates|licenses|licenses & certifications|awards)$/i,
  },
];

const MONTHS = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

/**
 * Cleans PDF/DOCX extraction artifacts (hyphenated line wraps, bullets, excess spaces).
 */
export function normalizeResumeText(raw) {
  return String(raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/([a-zA-Z])-\n([a-zA-Z])/g, '$1$2')
    .replace(/[•▪●◦‣]/g, '- ')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Segments normalized resume text into canonical sections while retaining full text
 * so messy layouts never lose information.
 */
export function segmentResumeSections(normalizedText) {
  const sections = {
    header: [],
    summary: [],
    skills: [],
    experience: [],
    projects: [],
    education: [],
    certifications: [],
  };

  let currentSection = 'header';
  const lines = normalizedText.split('\n');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const cleanedHeading = line.replace(/[:\-–_|]+$/g, '').trim();
    const matched =
      cleanedHeading.length <= 45 &&
      SECTION_PATTERNS.find((entry) => entry.pattern.test(cleanedHeading));

    if (matched) {
      currentSection = matched.key;
      continue;
    }

    sections[currentSection].push(line);
  }

  return Object.fromEntries(
    Object.entries(sections).map(([k, arr]) => [k, arr.join('\n')])
  );
}

function toMonthIndex(year, month = 0) {
  return year * 12 + month;
}

function parseDateToken(token, referenceDate = new Date()) {
  const clean = token.trim().toLowerCase();
  if (/^(present|current|now|till date|today)$/.test(clean)) {
    return toMonthIndex(referenceDate.getFullYear(), referenceDate.getMonth());
  }

  const slashMatch = clean.match(/^(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const month = Math.min(11, Math.max(0, Number(slashMatch[1]) - 1));
    const year = Number(slashMatch[2]);
    return toMonthIndex(year, month);
  }

  const monthYearMatch = clean.match(/^([a-z]+)\s*,?\s*(\d{4})$/);
  if (monthYearMatch && monthYearMatch[1] in MONTHS) {
    return toMonthIndex(Number(monthYearMatch[2]), MONTHS[monthYearMatch[1]]);
  }

  const yearOnlyMatch = clean.match(/^(\d{4})$/);
  if (yearOnlyMatch) {
    return toMonthIndex(Number(yearOnlyMatch[1]), 0);
  }

  return null;
}

/**
 * Extracts work date intervals, merges overlapping periods, and calculates total YoE.
 */
export function estimateYearsOfExperience(sections, fullText, referenceDate = new Date()) {
  const targetText = sections.experience?.trim() ? sections.experience : fullText;
  const dateToken =
    '(?:(?:jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\\s*,?\\s*\\d{4}|\\d{1,2}\\/\\d{4}|\\d{4})';
  const endToken = `(?:${dateToken}|present|current|now|today|till date)`;
  const rangeRegex = new RegExp(`(${dateToken})\\s*(?:-|–|—|to)\\s*(${endToken})`, 'gi');

  const intervals = [];
  const currentMonth = toMonthIndex(referenceDate.getFullYear(), referenceDate.getMonth());

  let match;
  while ((match = rangeRegex.exec(targetText)) !== null) {
    const start = parseDateToken(match[1], referenceDate);
    let end = parseDateToken(match[2], referenceDate);
    if (start == null || end == null) continue;
    // Year-only end dates (e.g. "2020 - 2022") typically span through year-end or at least 12 months if same year.
    if (/^\d{4}$/.test(match[2].trim()) && end >= start) {
      end = Math.min(currentMonth, end + 11);
    }
    if (end < start || start < 1970 * 12 || end > currentMonth + 12) continue;
    intervals.push([start, Math.max(start + 1, end)]);
  }

  if (intervals.length > 0) {
    intervals.sort((a, b) => a[0] - b[0]);
    const merged = [intervals[0]];
    for (let i = 1; i < intervals.length; i += 1) {
      const [s, e] = intervals[i];
      const last = merged[merged.length - 1];
      if (s <= last[1]) {
        last[1] = Math.max(last[1], e);
      } else {
        merged.push([s, e]);
      }
    }

    const totalMonths = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
    const estimatedYears = Math.round((totalMonths / 12) * 10) / 10;
    return {
      estimatedYears,
      confidence: sections.experience?.trim() ? 'high' : 'medium',
      intervalCount: merged.length,
    };
  }

  const explicitMatch = fullText.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience/i);
  if (explicitMatch) {
    return {
      estimatedYears: Number(explicitMatch[1]),
      confidence: 'medium',
      intervalCount: 0,
    };
  }

  return {
    estimatedYears: null,
    confidence: 'low',
    intervalCount: 0,
  };
}

/**
 * Extracts raw text from an uploaded buffer (PDF, DOCX, or UTF-8 text).
 */
export async function extractTextFromBuffer(buffer, sourceType) {
  if (!buffer || buffer.length === 0) {
    throw new ValidationError('Uploaded resume file is empty.');
  }

  if (sourceType === 'pdf') {
    try {
      const data = await pdfParse(buffer);
      return data.text || '';
    } catch {
      throw new ValidationError('Failed to parse PDF file. Ensure it is a valid, unencrypted PDF.');
    }
  }

  if (sourceType === 'docx') {
    try {
      const result = await mammoth.extractRawText({ buffer });
      return result.value || '';
    } catch {
      throw new ValidationError('Failed to parse DOCX file. Ensure it is a valid Word document.');
    }
  }

  return buffer.toString('utf8');
}

/**
 * Full resume parsing pipeline: normalize -> section -> extract global & per-section skills -> YoE.
 */
export function parseResumeText(rawText) {
  const normalizedText = normalizeResumeText(rawText);
  if (normalizedText.length < 30) {
    throw new ValidationError('Resume content is too short to analyze (minimum 30 characters).');
  }

  const sections = segmentResumeSections(normalizedText);
  const globalSkills = extractSkills(normalizedText, { includeImplicit: true });

  const sectionSkillSets = {
    experience: new Set(extractSkills(sections.experience).map((s) => s.id)),
    projects: new Set(extractSkills(sections.projects).map((s) => s.id)),
    skills: new Set(extractSkills(sections.skills).map((s) => s.id)),
    summary: new Set(extractSkills(sections.summary).map((s) => s.id)),
  };

  const skills = globalSkills.map((skill) => {
    const foundInSections = [];
    if (sectionSkillSets.experience.has(skill.id)) foundInSections.push('experience');
    if (sectionSkillSets.projects.has(skill.id)) foundInSections.push('projects');
    if (sectionSkillSets.skills.has(skill.id)) foundInSections.push('skills');
    if (sectionSkillSets.summary.has(skill.id)) foundInSections.push('summary');
    if (foundInSections.length === 0 && !skill.implicitOnly) foundInSections.push('general');

    let evidenceStrength = 'listed';
    if (skill.implicitOnly) {
      evidenceStrength = 'implicit';
    } else if (
      foundInSections.includes('experience') ||
      foundInSections.includes('projects')
    ) {
      evidenceStrength = 'strong';
    }

    return {
      ...skill,
      sections: foundInSections,
      evidenceStrength,
    };
  });

  const experience = estimateYearsOfExperience(sections, normalizedText);
  const detectedSections = Object.entries(sections)
    .filter(([, content]) => content.trim().length > 0)
    .map(([key]) => key);

  return {
    normalizedText,
    detectedSections,
    sections,
    skills,
    experience,
    wordCount: normalizedText.split(/\s+/).filter(Boolean).length,
  };
}
