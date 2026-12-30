/**
 * Security Verification Test: Firebase Auth Middleware, RBAC & CORS Allowlist
 */
const assert = require('assert');
const http = require('http');

const app = require('../server/index');
const { createFirebaseCustomToken } = require('../functions/middleware/authMiddleware');
const { isOriginAllowed, getAllowedOrigins } = require('../functions/config/corsConfig');

function request(port, method, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, method, path, headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch (e) {}
        resolve({ status: res.statusCode, headers: res.headers, body, json });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

(async () => {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;

  try {
    // 1. CORS unit checks
    assert.strictEqual(isOriginAllowed('https://shalah-hours-2026.web.app'), true, 'Official web.app origin must be allowed');
    assert.strictEqual(isOriginAllowed('https://shalah-hours-2026.firebaseapp.com'), true, 'Official firebaseapp.com origin must be allowed');
    assert.strictEqual(isOriginAllowed('https://evil.example.com'), false, 'Unknown origin must be blocked');
    assert.ok(getAllowedOrigins().includes('https://shalah-hours-2026.web.app'));

    // 2. Public endpoints stay accessible
    const health = await request(port, 'GET', '/api/health', { Origin: 'https://shalah-hours-2026.web.app' });
    assert.strictEqual(health.status, 200, 'GET /api/health should be 200');
    assert.strictEqual(health.headers['access-control-allow-origin'], 'https://shalah-hours-2026.web.app', 'Allowed origin must get ACAO header');

    const months = await request(port, 'GET', '/api/reports/available-months');
    assert.strictEqual(months.status, 200, 'GET /api/reports/available-months should be 200');

    // 3. Disallowed CORS origin is rejected with 403
    const evilCors = await request(port, 'GET', '/api/health', { Origin: 'https://evil.example.com' });
    assert.strictEqual(evilCors.status, 403, 'Disallowed CORS origin should be rejected with 403');
    assert.strictEqual(evilCors.headers['access-control-allow-origin'], undefined, 'Disallowed origin must NOT get ACAO header');

    // 4. Protected endpoints reject unauthenticated requests with 401
    const protectedEndpoints = [
      ['GET', '/api/users'],
      ['GET', '/api/reports'],
      ['GET', '/api/admin/reports'],
      ['GET', '/api/supervisor/reports/sup1'],
      ['GET', '/api/auth/demo-users'],
      ['GET', '/api/auth/me/012345678'],
      ['POST', '/api/auth/change-password'],
      ['GET', '/api/profile/012345678'],
      ['GET', '/api/upload/file123']
    ];

    for (const [method, endpoint] of protectedEndpoints) {
      const res = await request(port, method, endpoint);
      assert.strictEqual(res.status, 401, `${method} ${endpoint} without token must return 401, got ${res.status}`);
    }

    // 5. Invalid Bearer token is rejected with 401
    const badToken = await request(port, 'GET', '/api/users', { Authorization: 'Bearer invalid.jwt.token' });
    assert.strictEqual(badToken.status, 401, 'Invalid Bearer token must return 401');

    // 6. Firebase Custom Token generation works with service account
    const customToken = await createFirebaseCustomToken({
      id: 'test_teacher_01',
      role: 'teacher',
      district: 'מרכז',
      schoolCode: '123456'
    });
    assert.strictEqual(typeof customToken, 'string', 'Custom token must be a string');
    assert.strictEqual(customToken.split('.').length, 3, 'Custom token must be a valid 3-part JWT');

    console.log('ALL SECURITY CHECKS PASSED (Firebase Auth + RBAC + CORS)');
  } finally {
    server.close();
  }
})().catch((err) => {
  console.error('SECURITY TEST FAILED:', err);
  process.exit(1);
});
