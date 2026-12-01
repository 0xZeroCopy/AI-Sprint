import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createMemoryRepositories } from '../../src/repositories/memory/memoryRepositories.js';

function buildTestApp() {
  const repositories = createMemoryRepositories();
  const config = {
    port: 0,
    nodeEnv: 'test',
    logLevel: 'silent',
    jwtSecret: 'integration-test-jwt-secret-key-123456',
    jwtExpiresIn: '1h',
    storageDriver: 'memory',
    mongoUri: '',
    llm: { provider: 'none', apiKey: '', baseUrl: '', model: '', timeoutMs: 1000 },
  };
  return createApp({ config, repositories });
}

test('API end-to-end: auth, resume ingestion, deduplication, matching, caching, and user isolation', async () => {
  const app = buildTestApp();

  // 1. Health check
  const health = await request(app).get('/api/v1/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');
  assert.equal(health.body.storage.driver, 'memory');

  // 2. Protected route rejects missing token
  const unauth = await request(app).get('/api/v1/resumes');
  assert.equal(unauth.status, 401);

  // 3. Register User A and User B
  const regA = await request(app).post('/api/v1/auth/register').send({
    email: 'alice@example.com',
    name: 'Alice',
    password: 'password123',
  });
  assert.equal(regA.status, 201);
  assert.ok(regA.body.token);
  const tokenA = regA.body.token;

  // Duplicate email rejected
  const dupReg = await request(app).post('/api/v1/auth/register').send({
    email: 'alice@example.com',
    name: 'Alice',
    password: 'password123',
  });
  assert.equal(dupReg.status, 409);

  const regB = await request(app).post('/api/v1/auth/register').send({
    email: 'bob@example.com',
    name: 'Bob',
    password: 'password123',
  });
  const tokenB = regB.body.token;

  // 4. Upload resume as raw text and verify deduplication
  const sampleResume = `
Alice Johnson
Skills:
JavaScript, Node.js, Express, MongoDB, Git

Work Experience:
Backend Developer | Jan 2022 - Jan 2025
- Built REST APIs with Express and Node.js.
- Wrote unit tests with Jest and automated deployment pipelines.
`;

  const upload1 = await request(app)
    .post('/api/v1/resumes')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ resumeText: sampleResume, filename: 'alice.txt' });
  assert.equal(upload1.status, 201);
  assert.equal(upload1.body.deduplicated, false);
  const resumeId = upload1.body.resume.id;

  const upload2 = await request(app)
    .post('/api/v1/resumes')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ resumeText: sampleResume });
  assert.equal(upload2.status, 200);
  assert.equal(upload2.body.deduplicated, true);
  assert.equal(upload2.body.resume.id, resumeId);

  // 5. User B cannot access User A's resume
  const idorCheck = await request(app)
    .get(`/api/v1/resumes/${resumeId}`)
    .set('Authorization', `Bearer ${tokenB}`);
  assert.equal(idorCheck.status, 404);

  // 6. Compare resume against JD + verify cache hit
  const jdText = `
Backend Engineer (Node.js)
Requirements:
- 2+ years of experience in Node.js, TypeScript, PostgreSQL, and Docker
- Strong REST APIs and automated testing
Nice to Have:
- Redis caching
`;

  const match1 = await request(app)
    .post('/api/v1/matches')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ resumeId, jobDescription: jdText });
  assert.equal(match1.status, 201);
  assert.equal(match1.body.cached, false);
  assert.equal(match1.body.report.engineMode, 'deterministic');
  assert.equal(typeof match1.body.report.overallScore, 'number');
  assert.ok(match1.body.report.missingSkills.length > 0);
  assert.ok(match1.body.report.recommendations.length > 0);

  const match2 = await request(app)
    .post('/api/v1/matches')
    .set('Authorization', `Bearer ${tokenA}`)
    .send({ resumeId, jobDescription: jdText });
  assert.equal(match2.status, 200);
  assert.equal(match2.body.cached, true);
  assert.equal(match2.body.report.id, match1.body.report.id);

  // 7. Multipart text file upload + invalid magic bytes check
  const txtUpload = await request(app)
    .post('/api/v1/resumes')
    .set('Authorization', `Bearer ${tokenB}`)
    .attach('resume', Buffer.from(sampleResume, 'utf8'), 'bob.txt');
  assert.equal(txtUpload.status, 201);

  const fakePdf = await request(app)
    .post('/api/v1/resumes')
    .set('Authorization', `Bearer ${tokenB}`)
    .attach('resume', Buffer.from('not-a-real-pdf-header', 'utf8'), 'fake.pdf');
  assert.equal(fakePdf.status, 400);

  // 8. Resume detail returns sections & matchedAliases for Summary UI
  const resumeDetail = await request(app)
    .get(`/api/v1/resumes/${resumeId}`)
    .set('Authorization', `Bearer ${tokenA}`);
  assert.equal(resumeDetail.status, 200);
  assert.ok(resumeDetail.body.resume.sections);
  assert.ok(Array.isArray(resumeDetail.body.resume.skills[0]?.matchedAliases));

  // 9. Frontend Stitch UI pages are served cleanly
  const [idxRes, loginRes, sumRes, repRes] = await Promise.all([
    request(app).get('/'),
    request(app).get('/login.html'),
    request(app).get('/summary.html'),
    request(app).get('/reports.html'),
  ]);
  assert.equal(idxRes.status, 200);
  assert.equal(loginRes.status, 200);
  assert.equal(sumRes.status, 200);
  assert.equal(repRes.status, 200);
});
