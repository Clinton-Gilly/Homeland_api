// Load env vars (in production use a proper .env loader)
const path = require('path');
try {
  require('fs').readFileSync(path.join(__dirname, '../.env'), 'utf8')
    .split('\n')
    .forEach(line => {
      const [key, ...rest] = line.split('=');
      if (key && rest.length && !process.env[key.trim()]) {
        process.env[key.trim()] = rest.join('=').trim();
      }
    });
} catch { /* .env not present – rely on real environment vars */ }

const express = require('express');

const authRoutes      = require('./routes/auth');
const jobsRoutes      = require('./routes/jobs');
const contractRoutes  = require('./routes/contracts');

const app = express();
app.use(express.json());

// Health check
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Mount routes
app.use('/api/auth',      authRoutes);
app.use('/api/jobs',      jobsRoutes);
app.use('/api/contracts', contractRoutes);

// 404 fallback
app.use((_req, res) => res.status(404).json({ success: false, message: 'Route not found' }));

// Global error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log(`Homeland Hub API running on port ${PORT}`));
}

module.exports = app;
