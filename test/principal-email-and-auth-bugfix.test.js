const assert = require('assert');
const { FirestoreDB } = require('../functions/db/firestore-db');
const { isPlaceholderEmail, pickValidPrincipalEmail } = require('../functions/services/emailService');

async function runBugfixTests() {
  console.log('=== Running Bugfix Verification Tests (Systematic Debugging) ===\n');
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.log(`❌ FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  }

  // --- ISSUE 2 TESTS: Phone login must NOT be allowed when a different username is set ---

  // 1. User 'דודו' has username 'דודו' and phone '0547500384'.
  // Logging in with 'דודו' must succeed, but logging in with '054-7500384' or '0547500384' must FAIL!
  await test('1. User with Hebrew username (דודו) CANNOT log in using their phone number (054-7500384)', async () => {
    const validLogin = await FirestoreDB.getUserByCredentials('דודו', '1234');
    assert(validLogin && validLogin.id === 'דודו', 'Should allow login with defined username דודו');

    const phoneLogin = await FirestoreDB.getUserByCredentials('054-7500384', '1234');
    assert.strictEqual(phoneLogin, null, `Expected null when logging in with phone 054-7500384 for user דודו, got ${phoneLogin ? phoneLogin.id : null}`);

    const rawPhoneLogin = await FirestoreDB.getUserByCredentials('0547500384', '1234');
    assert.strictEqual(rawPhoneLogin, null, `Expected null when logging in with phone 0547500384 for user דודו, got ${rawPhoneLogin ? rawPhoneLogin.id : null}`);
  });

  // 2. Teacher 'גל מרגלית' has username '523346257' and phone '0507473232'.
  // Logging in with '523346257' must succeed, but logging in with phone '0507473232' must FAIL!
  await test('2. Teacher (גל מרגלית) with username 523346257 CANNOT log in using different phone number 0507473232', async () => {
    const validLogin = await FirestoreDB.getUserByCredentials('523346257', '1234');
    assert(validLogin && validLogin.id === '523346257', 'Should allow login with defined username 523346257');

    const phoneLogin = await FirestoreDB.getUserByCredentials('0507473232', '1234');
    assert.strictEqual(phoneLogin, null, `Expected null when logging in with phone 0507473232, got ${phoneLogin ? phoneLogin.id : null}`);
  });

  // 3. Teacher whose username IS their phone number (e.g. '502472002' / '0502472002') CAN still log in with phone formats
  await test('3. Teacher whose defined username IS their phone number (502472002) CAN log in with 050-247-2002 or 502472002', async () => {
    const login1 = await FirestoreDB.getUserByCredentials('502472002', '1234');
    assert(login1 && login1.id === '502472002', 'Should allow login with 502472002');

    const login2 = await FirestoreDB.getUserByCredentials('050-247-2002', '1234');
    assert(login2 && login2.id === '502472002', 'Should allow login with formatted 050-247-2002 when username is 502472002');
  });

  // 4. Custom user whose username was changed from phone to custom string CANNOT log in with phone
  await test('4. User whose username is changed from phone to custom_username CANNOT log in with their phone number', async () => {
    await FirestoreDB.saveUser({
      id: 'teacher_custom_u',
      username: 'teacher_custom_u',
      id_number: '0529998877', // simulate stale id_number from before rename
      oldId: '529998877',
      name: 'מורה בדיקת שם משתמש',
      password: 'SecretPass1',
      phone: '052-9998877',
      role: 'teacher'
    });

    try {
      const byUsername = await FirestoreDB.getUserByCredentials('teacher_custom_u', 'SecretPass1');
      assert(byUsername && byUsername.id === 'teacher_custom_u', 'Should log in with teacher_custom_u');

      const byPhone = await FirestoreDB.getUserByCredentials('0529998877', 'SecretPass1');
      assert.strictEqual(byPhone, null, 'Should NOT log in with phone 0529998877 when username is teacher_custom_u');

      const byPhoneNoZero = await FirestoreDB.getUserByCredentials('529998877', 'SecretPass1');
      assert.strictEqual(byPhoneNoZero, null, 'Should NOT log in with 529998877 when username is teacher_custom_u');
    } finally {
      await FirestoreDB.deleteUser('teacher_custom_u');
    }
  });

  // --- ISSUE 1 TESTS: Principal email resolution & placeholder filtering ---
  await test('5. pickValidPrincipalEmail ignores placeholder emails and strips invisible BiDi characters', async () => {
    assert.strictEqual(typeof isPlaceholderEmail, 'function', 'isPlaceholderEmail must be exported');
    assert.strictEqual(typeof pickValidPrincipalEmail, 'function', 'pickValidPrincipalEmail must be exported');

    assert.strictEqual(isPlaceholderEmail('principal@school.gov.il'), true);
    assert.strictEqual(isPlaceholderEmail('principal@rabin-kfs.org.il'), true);
    assert.strictEqual(isPlaceholderEmail('real.principal@educ.org.il'), false);

    // When targetEmail is placeholder but teacher has real email, pick real email
    const resolved = pickValidPrincipalEmail(
      'principal@school.gov.il',
      '\u200Farielcohen012@gmail.com\u200E ',
      'principal@rabin-kfs.org.il'
    );
    assert.strictEqual(resolved, 'arielcohen012@gmail.com');
  });

  await test('6. Principal email field is removed from teacher profile update (public/profile.html & public/js/profile.js)', async () => {
    const fs = require('fs');
    const path = require('path');
    const profileHtml = fs.readFileSync(path.join(__dirname, '../public/profile.html'), 'utf8');
    const profileJs = fs.readFileSync(path.join(__dirname, '../public/js/profile.js'), 'utf8');

    assert(!profileHtml.includes('prof-principal-email'), 'profile.html should not contain prof-principal-email');
    assert(!profileJs.includes('prof-principal-email'), 'profile.js should not reference prof-principal-email');
  });

  await test('7. Automatic email sending to principals is removed on teacher report submission and shareable link modal opens', async () => {
    const fs = require('fs');
    const path = require('path');
    const teacherJs = fs.readFileSync(path.join(__dirname, '../public/js/teacher.js'), 'utf8');
    const apiJs = fs.readFileSync(path.join(__dirname, '../public/js/api.js'), 'utf8');

    assert(!teacherJs.includes('sendAutomaticPrincipalEmail'), 'teacher.js should not call sendAutomaticPrincipalEmail');
    assert(teacherJs.includes('openPrincipalEmailDispatchModal'), 'teacher.js should open the principal link modal upon submission');
    assert(!apiJs.includes('/send-principal-email'), 'api.js should not automatically call /send-principal-email');
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runBugfixTests().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
