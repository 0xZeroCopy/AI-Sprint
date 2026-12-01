import { asyncHandler } from '../utils/asyncHandler.js';

function summarizeResume(resume, includeSections = false) {
  return {
    id: resume.id,
    filename: resume.filename,
    sourceType: resume.sourceType,
    contentHash: resume.contentHash,
    detectedSections: resume.parsed.detectedSections,
    ...(includeSections ? { sections: resume.parsed.sections } : {}),
    skills: resume.parsed.skills.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      evidenceStrength: s.evidenceStrength,
      sections: s.sections,
      matchedAliases: s.matchedAliases || [],
      implicitOnly: Boolean(s.implicitOnly),
    })),
    experience: resume.parsed.experience,
    wordCount: resume.parsed.wordCount,
    createdAt: resume.createdAt,
  };
}

export function createResumeController({ resumeService }) {
  return {
    uploadOrCreate: asyncHandler(async (req, res) => {
      const { resume, deduplicated } = await resumeService.ingestResume({
        userId: req.user.id,
        file: req.file,
        rawText: req.body?.resumeText,
        filename: req.body?.filename,
      });

      res.status(deduplicated ? 200 : 201).json({
        deduplicated,
        resume: summarizeResume(resume, true),
      });
    }),

    getById: asyncHandler(async (req, res) => {
      const resume = await resumeService.getResume({
        userId: req.user.id,
        resumeId: req.params.id,
      });
      res.status(200).json({ resume: summarizeResume(resume, true) });
    }),

    list: asyncHandler(async (req, res) => {
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const result = await resumeService.listResumes({ userId: req.user.id, limit, offset });
      res.status(200).json({
        items: result.items.map(summarizeResume),
        total: result.total,
        limit,
        offset,
      });
    }),

    remove: asyncHandler(async (req, res) => {
      const result = await resumeService.deleteResume({
        userId: req.user.id,
        resumeId: req.params.id,
      });
      res.status(200).json(result);
    }),
  };
}
