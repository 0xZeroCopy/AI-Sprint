import mongoose from 'mongoose';
import {
  JobDescriptionModel,
  MatchReportModel,
  ResumeModel,
  UserModel,
} from './models.js';

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function serializeDoc(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const { _id, __v, updatedAt, ...rest } = obj;
  return {
    id: String(_id),
    ...Object.fromEntries(
      Object.entries(rest).map(([k, v]) => [
        k,
        v instanceof mongoose.Types.ObjectId ? String(v) : v,
      ])
    ),
    createdAt:
      obj.createdAt instanceof Date ? obj.createdAt.toISOString() : obj.createdAt,
  };
}

/**
 * MongoDB repository implementations mirroring the memory repository contract.
 */
export function createMongoRepositories() {
  return {
    driver: 'mongo',
    async healthCheck() {
      const state = mongoose.connection.readyState;
      return {
        driver: 'mongo',
        status: state === 1 ? 'ok' : 'degraded',
        readyState: state,
      };
    },
    async close() {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    },

    users: {
      async create({ email, name, passwordHash }) {
        try {
          const doc = await UserModel.create({
            email: email.toLowerCase().trim(),
            name: name.trim(),
            passwordHash,
          });
          return serializeDoc(doc);
        } catch (err) {
          if (err?.code === 11000) return null;
          throw err;
        }
      },

      async findByEmail(email) {
        const doc = await UserModel.findOne({ email: String(email).toLowerCase().trim() }).lean();
        return serializeDoc(doc);
      },

      async findById(id) {
        if (!isValidObjectId(id)) return null;
        const doc = await UserModel.findById(id).lean();
        return serializeDoc(doc);
      },
    },

    resumes: {
      async create({ userId, filename, sourceType, contentHash, rawText, parsed }) {
        const doc = await ResumeModel.create({
          userId,
          filename: filename || 'resume.txt',
          sourceType,
          contentHash,
          rawText,
          parsed,
        });
        return serializeDoc(doc);
      },

      async findByIdForUser(id, userId) {
        if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
        const doc = await ResumeModel.findOne({ _id: id, userId }).lean();
        return serializeDoc(doc);
      },

      async findByHashForUser(contentHash, userId) {
        if (!isValidObjectId(userId)) return null;
        const doc = await ResumeModel.findOne({ contentHash, userId }).lean();
        return serializeDoc(doc);
      },

      async listByUser(userId, { limit = 20, offset = 0 } = {}) {
        if (!isValidObjectId(userId)) return { items: [], total: 0 };
        const [docs, total] = await Promise.all([
          ResumeModel.find({ userId }).sort({ createdAt: -1 }).skip(offset).limit(limit).lean(),
          ResumeModel.countDocuments({ userId }),
        ]);
        return { items: docs.map(serializeDoc), total };
      },

      async deleteByIdForUser(id, userId) {
        if (!isValidObjectId(id) || !isValidObjectId(userId)) return false;
        const res = await ResumeModel.deleteOne({ _id: id, userId });
        return res.deletedCount > 0;
      },
    },

    jobDescriptions: {
      async create({ userId, title, contentHash, rawText, parsed }) {
        const doc = await JobDescriptionModel.create({
          userId,
          title: title || parsed?.inferredTitle || 'Untitled Role',
          contentHash,
          rawText,
          parsed,
        });
        return serializeDoc(doc);
      },

      async findByHashForUser(contentHash, userId) {
        if (!isValidObjectId(userId)) return null;
        const doc = await JobDescriptionModel.findOne({ contentHash, userId }).lean();
        return serializeDoc(doc);
      },

      async findByIdForUser(id, userId) {
        if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
        const doc = await JobDescriptionModel.findOne({ _id: id, userId }).lean();
        return serializeDoc(doc);
      },
    },

    matchReports: {
      async create(payload) {
        const doc = await MatchReportModel.create(payload);
        return serializeDoc(doc);
      },

      async findByCacheKey({ userId, resumeHash, jdHash, engineMode }) {
        if (!isValidObjectId(userId)) return null;
        const doc = await MatchReportModel.findOne({
          userId,
          resumeHash,
          jdHash,
          engineMode,
        }).lean();
        return serializeDoc(doc);
      },

      async findByIdForUser(id, userId) {
        if (!isValidObjectId(id) || !isValidObjectId(userId)) return null;
        const doc = await MatchReportModel.findOne({ _id: id, userId }).lean();
        return serializeDoc(doc);
      },

      async listByUser(userId, { limit = 20, offset = 0 } = {}) {
        if (!isValidObjectId(userId)) return { items: [], total: 0 };
        const [docs, total] = await Promise.all([
          MatchReportModel.find({ userId })
            .sort({ createdAt: -1 })
            .skip(offset)
            .limit(limit)
            .lean(),
          MatchReportModel.countDocuments({ userId }),
        ]);
        return { items: docs.map(serializeDoc), total };
      },
    },
  };
}
