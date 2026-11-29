import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.DISABLE_AUTH = 'false';
process.env.YOUTUBE_API_KEY = '';
process.env.X_BEARER_TOKEN = '';
process.env.META_ACCESS_TOKEN = '';
process.env.GEMINI_API_KEY = '';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/jandrishti_test';
process.env.JWT_SECRET = 'test_secret_key_for_jandrishti_integration_suite';

const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { default: app } = await import('../src/app.js');

let authToken = '';
let createdSchemeId = '';

describe('JanDrishti AI Production Backend Integration Tests', () => {
  before(async () => {
    await connectDB(process.env.MONGODB_URI);
    await mongoose.connection.dropDatabase();
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDB();
  });

  it('GET /api/v1/health returns ok and connected DB', async () => {
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.dbState, 'connected');
  });

  it('POST /api/v1/auth/register creates a nodal officer and returns JWT', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Nodal Officer Test',
      email: 'officer@gov.in',
      password: 'SecurePassword123!',
      department: 'Ministry of Agriculture',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
    authToken = res.body.data.token;
  });

  it('GET /api/v1/auth/me rejects unauthenticated and accepts valid JWT', async () => {
    const unauth = await request(app).get('/api/v1/auth/me');
    assert.equal(unauth.status, 401);

    const auth = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${authToken}`);
    assert.equal(auth.status, 200);
    assert.equal(auth.body.data.user.email, 'officer@gov.in');
  });

  it('POST /api/v1/schemes creates and lists a government scheme', async () => {
    const createRes = await request(app)
      .post('/api/v1/schemes')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        name: 'PM-KISAN',
        department: 'Ministry of Agriculture',
        keywords: ['PM KISAN', 'PMKISAN'],
        hashtags: ['PMKisan'],
      });
    assert.equal(createRes.status, 201);
    createdSchemeId = createRes.body.data._id;

    const listRes = await request(app)
      .get('/api/v1/schemes')
      .set('Authorization', `Bearer ${authToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.length, 1);
    assert.equal(listRes.body.data[0].mentions, 0);
  });

  it('POST /api/v1/ingestion/sync reports not_configured cleanly without dummy data', async () => {
    const res = await request(app)
      .post('/api/v1/ingestion/sync')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ schemeId: createdSchemeId, platforms: ['youtube', 'x'] });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.results.length, 2);
    assert.equal(res.body.data.results[0].postsFetched, 0);
  });

  it('Analytics endpoints return real zeroed aggregates when no posts exist', async () => {
    const [overview, trends, platforms, viral, creators, outreach, insights] = await Promise.all([
      request(app).get('/api/v1/analytics/overview').set('Authorization', `Bearer ${authToken}`),
      request(app).get('/api/v1/analytics/trends').set('Authorization', `Bearer ${authToken}`),
      request(app).get('/api/v1/analytics/platforms').set('Authorization', `Bearer ${authToken}`),
      request(app).get('/api/v1/analytics/viral').set('Authorization', `Bearer ${authToken}`),
      request(app).get('/api/v1/creators').set('Authorization', `Bearer ${authToken}`),
      request(app).get('/api/v1/outreach').set('Authorization', `Bearer ${authToken}`),
      request(app).get('/api/v1/ai-insights').set('Authorization', `Bearer ${authToken}`),
    ]);

    assert.equal(overview.status, 200);
    assert.equal(overview.body.data.activeSchemes, 1);
    assert.equal(overview.body.data.totalMentions, 0);
    assert.equal(trends.status, 200);
    assert.deepEqual(trends.body.data, []);
    assert.equal(platforms.status, 200);
    assert.equal(viral.status, 200);
    assert.equal(creators.status, 200);
    assert.equal(outreach.status, 200);
    assert.equal(insights.status, 200);
  });
});

