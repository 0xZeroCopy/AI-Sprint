import { extractTextFromBuffer, parseResumeText } from '../domain/resumeParser.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';
import { sha256Normalized } from '../utils/hash.js';

/**
 * Manages resume ingestion, deduplication, parsing, and user-scoped persistence.
 */
export function createResumeService({ resumeRepo }) {
  return {
    async ingestResume({ userId, file, rawText, filename }) {
      let sourceType = 'text';
      let resolvedName = filename || 'resume.txt';
      let extractedText = rawText;

      if (file) {
        sourceType = file.detectedSourceType;
        resolvedName = file.originalname || `resume.${sourceType}`;
        extractedText = await extractTextFromBuffer(file.buffer, sourceType);
      }

      if (!extractedText || !String(extractedText).trim()) {
        throw new ValidationError('Provide either a resume file (PDF, DOCX, TXT) or resumeText.');
      }
      if (String(extractedText).length > 20000) {
        throw new ValidationError('resumeText must be 20,000 characters or fewer.');
      }

      const parsed = parseResumeText(extractedText);
      const contentHash = sha256Normalized(parsed.normalizedText);

      const existing = await resumeRepo.findByHashForUser(contentHash, userId);
      if (existing) {
        return { resume: existing, deduplicated: true };
      }

      const resume = await resumeRepo.create({
        userId,
        filename: resolvedName,
        sourceType,
        contentHash,
        rawText: parsed.normalizedText,
        parsed,
      });

      return { resume, deduplicated: false };
    },

    async getResume({ userId, resumeId }) {
      const resume = await resumeRepo.findByIdForUser(resumeId, userId);
      if (!resume) {
        throw new NotFoundError('Resume not found.');
      }
      return resume;
    },

    async listResumes({ userId, limit, offset }) {
      return resumeRepo.listByUser(userId, { limit, offset });
    },

    async deleteResume({ userId, resumeId }) {
      const deleted = await resumeRepo.deleteByIdForUser(resumeId, userId);
      if (!deleted) {
        throw new NotFoundError('Resume not found.');
      }
      return { deleted: true };
    },
  };
}
