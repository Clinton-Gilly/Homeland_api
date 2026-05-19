/**
 * Q20 – Automated Tests (Jest + Supertest)
 * Tests:
 *  1. Successful registration returns 201 with correct fields (no password)
 *  2. Login with wrong password returns 401
 *  3. Freelancer cannot POST a job (returns 403)
 */

process.env.JWT_ACCESS_SECRET  = 'test_access_secret';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret';
process.env.DB_PATH = ':memory:'; // Use in-memory SQLite for tests

const request = require('supertest');
const app = require('../src/app');

// ─── Helper data ─────────────────────────────────────────────────────────────
const employer = {
  name: 'Alice Employer',
  email: 'alice@example.com',
  phone: '0712345678',
  password: 'Password1',
  role: 'employer',
};

const freelancer = {
  name: 'Bob Freelancer',
  email: 'bob@example.com',
  phone: '0798765432',
  password: 'Password1',
  role: 'freelancer',
};

// ─── Test 1: Successful registration returns 201 with correct fields ──────────
describe('POST /api/auth/register', () => {
  test('returns 201 with user object (no password field)', async () => {
    const res = await request(app).post('/api/auth/register').send(employer);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const user = res.body.data.user;
    expect(user).toBeDefined();
    expect(user.id).toBeDefined();
    expect(user.email).toBe(employer.email);
    expect(user.role).toBe('employer');
    expect(user.name).toBe(employer.name);
    // Critical: password hash must NOT be present
    expect(user.password).toBeUndefined();
  });
});

// ─── Test 2: Login with wrong password returns 401 ───────────────────────────
describe('POST /api/auth/login', () => {
  beforeAll(async () => {
    // Ensure freelancer is registered
    await request(app).post('/api/auth/register').send(freelancer);
  });

  test('returns 401 when password is wrong', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: freelancer.email,
      password: 'WrongPassword9',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('returns 200 with tokens on correct credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: freelancer.email,
      password: freelancer.password,
    });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.refreshToken).toBeDefined();
  });
});

// ─── Test 3: Freelancer cannot POST a job (returns 403) ─────────────────────
describe('POST /api/jobs (role guard)', () => {
  let freelancerToken;

  beforeAll(async () => {
    // Register + login as freelancer to get a token
    await request(app).post('/api/auth/register').send({
      ...freelancer,
      email: 'bob2@example.com',
    });
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'bob2@example.com',
      password: freelancer.password,
    });
    freelancerToken = loginRes.body.data?.accessToken;
  });

  test('returns 403 when a freelancer attempts to create a job', async () => {
    const res = await request(app)
      .post('/api/jobs')
      .set('Authorization', `Bearer ${freelancerToken}`)
      .send({
        title: 'Build a website',
        description: 'Need a website built fast',
        category: 'Web Development',
        location: 'Nairobi',
        budget: 50000,
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });
});
