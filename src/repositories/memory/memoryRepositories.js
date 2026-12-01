import crypto from 'node:crypto';

function clone(value) {
  return value == null ? value : structuredClone(value);
}

/**
 * Creates a full set of in-memory repositories suitable for stateless/local runs
 * and fast integration tests while preserving the exact contract of MongoDB repos.
 */
export function createMemoryRepositories() {
  const users = new Map();
  const usersByEmail = new Map();
  const resumes = new Map();
  const jobDescriptions = new Map();
  const matchReports = new Map();

  return {
    driver: 'memory',
    async healthCheck() {
      return { driver: 'memory', status: 'ok' };
    },
    async close() {},

    users: {
      async create({ email, name, passwordHash }) {
        const normalizedEmail = email.toLowerCase().trim();
        if (usersByEmail.has(normalizedEmail)) {
          return null;
        }
        const record = {
          id: crypto.randomUUID(),
          email: normalizedEmail,
          name: name.trim(),
          passwordHash,
          createdAt: new Date().toISOString(),
        };
        users.set(record.id, record);
        usersByEmail.set(normalizedEmail, record.id);
        return clone(record);
      },

      async findByEmail(email) {
        const id = usersByEmail.get(String(email).toLowerCase().trim());
        return id ? clone(users.get(id)) : null;
      },

      async findById(id) {
        return clone(users.get(id) ?? null);
      },
    },

    resumes: {
      async create({ userId, filename, sourceType, contentHash, rawText, parsed }) {
        const record = {
          id: crypto.randomUUID(),
          userId,
          filename: filename || 'resume.txt',
          sourceType,
          contentHash,
          rawText,
          parsed,
          createdAt: new Date().toISOString(),
        };
        resumes.set(record.id, record);
        return clone(record);
      },

      async findByIdForUser(id, userId) {
        const item = resumes.get(id);
        if (!item || item.userId !== userId) return null;
        return clone(item);
      },

      async findByHashForUser(contentHash, userId) {
        for (const item of resumes.values()) {
          if (item.userId === userId && item.contentHash === contentHash) {
            return clone(item);
          }
        }
        return null;
      },

      async listByUser(userId, { limit = 20, offset = 0 } = {}) {
        const all = Array.from(resumes.values())
          .filter((item) => item.userId === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return {
          items: clone(all.slice(offset, offset + limit)),
          total: all.length,
        };
      },

      async deleteByIdForUser(id, userId) {
        const item = resumes.get(id);
        if (!item || item.userId !== userId) return false;
        resumes.delete(id);
        return true;
      },
    },

    jobDescriptions: {
      async create({ userId, title, contentHash, rawText, parsed }) {
        const record = {
          id: crypto.randomUUID(),
          userId,
          title: title || parsed?.inferredTitle || 'Untitled Role',
          contentHash,
          rawText,
          parsed,
          createdAt: new Date().toISOString(),
        };
        jobDescriptions.set(record.id, record);
        return clone(record);
      },

      async findByHashForUser(contentHash, userId) {
        for (const item of jobDescriptions.values()) {
          if (item.userId === userId && item.contentHash === contentHash) {
            return clone(item);
          }
        }
        return null;
      },

      async findByIdForUser(id, userId) {
        const item = jobDescriptions.get(id);
        if (!item || item.userId !== userId) return null;
        return clone(item);
      },
    },

    matchReports: {
      async create(payload) {
        const record = {
          id: crypto.randomUUID(),
          ...payload,
          createdAt: new Date().toISOString(),
        };
        matchReports.set(record.id, record);
        return clone(record);
      },

      async findByCacheKey({ userId, resumeHash, jdHash, engineMode }) {
        for (const item of matchReports.values()) {
          if (
            item.userId === userId &&
            item.resumeHash === resumeHash &&
            item.jdHash === jdHash &&
            item.engineMode === engineMode
          ) {
            return clone(item);
          }
        }
        return null;
      },

      async findByIdForUser(id, userId) {
        const item = matchReports.get(id);
        if (!item || item.userId !== userId) return null;
        return clone(item);
      },

      async listByUser(userId, { limit = 20, offset = 0 } = {}) {
        const all = Array.from(matchReports.values())
          .filter((item) => item.userId === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return {
          items: clone(all.slice(offset, offset + limit)),
          total: all.length,
        };
      },
    },
  };
}
