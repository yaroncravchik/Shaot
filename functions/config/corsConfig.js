/**
 * Centralized CORS Allowlist Configuration
 * Restricts cross-origin API access to official Shalah Firebase Hosting domains
 * and local development origins.
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'https://shalah-hours-2026.web.app',
  'https://shalah-hours-2026.firebaseapp.com',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'http://localhost:5001',
  'http://127.0.0.1:5001',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

function getAllowedOrigins() {
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]));
}

function isOriginAllowed(origin) {
  // Allow same-origin requests, server-to-server calls, and CLI health checks without Origin header
  if (!origin) return true;
  const allowed = getAllowedOrigins();
  return allowed.includes(origin);
}

function buildCorsOptions() {
  return {
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      const err = new Error(`Origin not allowed by CORS policy: ${origin}`);
      err.status = 403;
      return callback(err);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
  };
}

module.exports = {
  DEFAULT_ALLOWED_ORIGINS,
  getAllowedOrigins,
  isOriginAllowed,
  buildCorsOptions
};
