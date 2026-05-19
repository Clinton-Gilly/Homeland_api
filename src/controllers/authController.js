const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../config/database');

const ACCESS_SECRET  = () => process.env.JWT_ACCESS_SECRET  || 'access_secret';
const REFRESH_SECRET = () => process.env.JWT_REFRESH_SECRET || 'refresh_secret';

function makeAccessToken(userId, role) {
  return jwt.sign({ userId, role }, ACCESS_SECRET(), { expiresIn: '1h' });
}

function makeRefreshToken(userId, role) {
  return jwt.sign({ userId, role }, REFRESH_SECRET(), { expiresIn: '7d' });
}

// POST /api/auth/register
async function register(req, res) {
  try {
    const db = getDb();
    const { name, email, phone, password, role } = req.body;

    // Check duplicate email
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ success: false, errors: { email: 'Email already registered' } });
    }

    const hashed = await bcrypt.hash(password, 12);
    const id = uuidv4();

    db.prepare(
      'INSERT INTO users (id, name, email, phone, password, role) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, name, email, phone, hashed, role);

    const user = db.prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?').get(id);

    return res.status(201).json({ success: true, data: { user } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// POST /api/auth/login
async function login(req, res) {
  try {
    const db = getDb();
    const { email, password } = req.body;

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const accessToken  = makeAccessToken(user.id, user.role);
    const refreshToken = makeRefreshToken(user.id, user.role);

    // Persist refresh token
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      'INSERT INTO refresh_tokens (id, user_id, token, expires_at) VALUES (?, ?, ?, ?)'
    ).run(uuidv4(), user.id, refreshToken, expiresAt);

    return res.status(200).json({ success: true, data: { accessToken, refreshToken } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

// POST /api/auth/refresh
function refresh(req, res) {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    return res.status(400).json({ success: false, errors: { refreshToken: 'Refresh token required' } });
  }

  try {
    const db = getDb();
    const payload = jwt.verify(refreshToken, REFRESH_SECRET());

    // Check token exists in DB
    const stored = db.prepare('SELECT * FROM refresh_tokens WHERE token = ?').get(refreshToken);
    if (!stored) {
      return res.status(401).json({ success: false, message: 'Refresh token not recognised' });
    }
    if (new Date(stored.expires_at) < new Date()) {
      return res.status(401).json({ success: false, message: 'Refresh token expired' });
    }

    const newAccessToken = makeAccessToken(payload.userId, payload.role);
    return res.status(200).json({ success: true, data: { accessToken: newAccessToken } });
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid refresh token' });
  }
}

// GET /api/auth/me  (protected)
function me(req, res) {
  try {
    const db = getDb();
    const user = db
      .prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?')
      .get(req.user.userId);

    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    return res.status(200).json({ success: true, data: { user } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Server error', detail: err.message });
  }
}

module.exports = { register, login, refresh, me };
