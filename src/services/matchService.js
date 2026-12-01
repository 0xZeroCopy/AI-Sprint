import { analyzeJobDescription } from '../domain/jdAnalyzer.js';
import { prioritizeMissingSkills } from '../domain/priorityEngine.js';
import { calculateMatchScores } from '../domain/scoringEngine.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';
import { sha256Normalized } from '../utils/hash.js';

function verdictFromScore(score) {
  if (score >= 80) return 'strong_match';
  if (score >= 60) return 'good_match';
  if (score >= 40) return 'partial_match';
  return 'weak_match';
}

/**
 * Orchestrates resume retrieval/ingestion, JD analysis, hybrid matching,
 * score computation, missing-skill prioritization, and report caching.
 */
export function createMatchService({
  resumeService,
  jdRepo,
  matchReportRepo,
  llmAdapter,
}) {
  return {
    async compareResumeToJob({
      userId,
      resumeId,
      file,
      resumeText,
      jobDescription,
      jobTitle,
      forceDeterministic = false,
      bypassCache = false,
    }) {
      if (!jobDescription || !String(jobDescription).trim()) {
        throw new ValidationError('jobDescription is required.');
      }
      if (String(jobDescription).length > 20000) {
        throw new ValidationError('jobDescription must be 20,000 characters or fewer.');
      }

      let resume;
      if (resumeId) {
        resume = await resumeService.getResume({ userId, resumeId });
      } else {
        const ingested = await resumeService.ingestResume({
          userId,
          file,
          rawText: resumeText,
        });
        resume = ingested.resume;
      }

      const analyzedJd = analyzeJobDescription(jobDescription, jobTitle);
      const jdHash = sha256Normalized(`${jobTitle || ''}\n${jobDescription}`);
      const targetMode =
        !forceDeterministic && llmAdapter?.isConfigured ? 'hybrid' : 'deterministic';

      if (!bypassCache) {
        const cached = await matchReportRepo.findByCacheKey({
          userId,
          resumeHash: resume.contentHash,
          jdHash,
          engineMode: targetMode,
        });
        if (cached) {
          return { report: cached, cached: true };
        }
      }

      let jdRecord = await jdRepo.findByHashForUser(jdHash, userId);
      if (!jdRecord) {
        jdRecord = await jdRepo.create({
          userId,
          title: analyzedJd.inferredTitle,
          contentHash: jdHash,
          rawText: jobDescription.trim(),
          parsed: analyzedJd,
        });
      }

      // First deterministic pass identifies missing skills to keep any LLM check narrowly scoped.
      const initialScores = calculateMatchScores({
        parsedResume: resume.parsed,
        analyzedJd,
      });

      const llmResult =
        forceDeterministic || !llmAdapter
          ? {
              used: false,
              mode: 'deterministic',
              semanticBridges: [],
              tailoredAdvice: [],
              fallbackReason: forceDeterministic ? 'forced_deterministic' : 'no_adapter',
            }
          : await llmAdapter.analyzeSemanticGaps({
              resumeText: resume.rawText,
              jdText: jobDescription,
              missingSkills: initialScores.rawMissingSkills,
            });

      const finalScores = llmResult.used
        ? calculateMatchScores({
            parsedResume: resume.parsed,
            analyzedJd,
            semanticBridges: llmResult.semanticBridges,
          })
        : initialScores;

      const { missingSkills, recommendations } = prioritizeMissingSkills({
        rawMissingSkills: finalScores.rawMissingSkills,
        parsedResume: resume.parsed,
        tailoredAdvice: llmResult.tailoredAdvice,
      });

      const summary = {
        verdict: verdictFromScore(finalScores.overallScore),
        jobTitle: jdRecord.title,
        matchedCount: finalScores.matchedSkills.length,
        missingCount: missingSkills.length,
        immediateWinsCount: missingSkills.filter((s) => s.priorityBucket === 'add_immediately').length,
        topSkillsToAddFirst: recommendations.slice(0, 3).map((r) => r.skillName),
        llmFallbackReason: llmResult.fallbackReason,
      };

      const report = await matchReportRepo.create({
        userId,
        resumeId: resume.id,
        jobDescriptionId: jdRecord.id,
        resumeHash: resume.contentHash,
        jdHash,
        engineMode: llmResult.mode,
        overallScore: finalScores.overallScore,
        breakdown: finalScores.breakdown,
        matchedSkills: finalScores.matchedSkills,
        missingSkills,
        recommendations,
        summary,
      });

      return { report, cached: false };
    },

    async getReport({ userId, reportId }) {
      const report = await matchReportRepo.findByIdForUser(reportId, userId);
      if (!report) {
        throw new NotFoundError('Match report not found.');
      }
      return report;
    },

    async listReports({ userId, limit, offset }) {
      return matchReportRepo.listByUser(userId, { limit, offset });
    },
  };
}
