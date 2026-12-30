/**
 * Regression test for password backdoor bypass (e.g. admin logging in with 1234).
 * Ensures that when a user has a password stored, ONLY that exact password is accepted
 * (no fallback to 1234, 123456, phone, ID, or last 4 digits).
 */
const assert = require('assert');
const { FirestoreDB } = require('../functions/db/firestore-db');

(async () => {
  // 1. Site admin MUST NOT log in with backdoor / fallback secrets
  const rejectedSecretsForAdmin = ['1234', '123456', '0500000000', '0000', 'admin', 'yaron111', 'wrongpass'];
  for (const secret of rejectedSecretsForAdmin) {
    const res = await FirestoreDB.getUserByCredentials('admin', secret);
    assert.strictEqual(
      res,
      null,
      `SECURITY FAILURE: admin must NOT authenticate with "${secret}"`
    );
  }

  // 2. Site admin MUST log in with the real password
  const adminOk = await FirestoreDB.getUserByCredentials('admin', 'Yaron111');
  assert.ok(adminOk && adminOk.id === 'admin', 'admin must authenticate with its real password');

  // 3. A user whose stored password IS "1234" still authenticates with "1234",
  //    but NOT with "123456" or arbitrary fallbacks
  const duduOk = await FirestoreDB.getUserByCredentials('דודו', '1234');
  assert.ok(duduOk && duduOk.id === 'דודו', 'User with actual stored password 1234 should still log in with 1234');

  const duduBad = await FirestoreDB.getUserByCredentials('דודו', '123456');
  assert.strictEqual(duduBad, null, 'User with stored password 1234 must NOT log in with 123456');

  console.log('PASSWORD BACKDOOR REGRESSION TEST PASSED');
})().catch((err) => {
  console.error('PASSWORD BACKDOOR REGRESSION TEST FAILED:', err.message);
  process.exit(1);
});
