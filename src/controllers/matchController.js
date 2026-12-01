import { asyncHandler } from '../utils/asyncHandler.js';

export function createMatchController({ matchService }) {
  return {
    compare: asyncHandler(async (req, res) => {
      const {
        resumeId,
        resumeText,
        jobDescription,
        jobTitle,
        forceDeterministic,
        bypassCache,
      } = req.body || {};

      const { report, cached } = await matchService.compareResumeToJob({
        userId: req.user.id,
        resumeId,
        file: req.file,
        resumeText,
        jobDescription,
        jobTitle,
        forceDeterministic: forceDeterministic === true || forceDeterministic === 'true',
        bypassCache: bypassCache === true || bypassCache === 'true',
      });

      res.status(cached ? 200 : 201).json({ cached, report });
    }),

    getById: asyncHandler(async (req, res) => {
      const report = await matchService.getReport({
        userId: req.user.id,
        reportId: req.params.id,
      });
      res.status(200).json({ report });
    }),

    list: asyncHandler(async (req, res) => {
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const result = await matchService.listReports({ userId: req.user.id, limit, offset });
      res.status(200).json({
        items: result.items,
        total: result.total,
        limit,
        offset,
      });
    }),
  };
}
