
import { randomUUID } from 'node:crypto';

const base = 'http://127.0.0.1:8787/api';

const suffix = randomUUID().slice(0, 8);
const emailA = `test-a-${suffix}@example.test`;
const emailB = `test-b-${suffix}@example.test`;
const password = randomUUID() + 'Aa!9';

let passed = 0;

async function test(
  label,
  path,
  expected,
  method = 'GET',
  data,
  token,
  verify = () => true,
) {
  const response = await fetch(base + path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(data !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : {}),
    },
    ...(data !== undefined
      ? { body: JSON.stringify(data) }
      : {}),
  });

  const result = await response.json();

  const ok =
    response.status === expected && verify(result);

  console.log(
    `${ok ? 'PASS' : 'FAIL'} | ${label} | HTTP ${response.status}`,
  );

  if (!ok) {
    throw new Error(
      `Expected ${expected}; received ${response.status}. ` +
      (result.error ?? 'Response check failed'),
    );
  }

  passed++;

  return result;
}

async function main() {
  // 1. Registration
  const a = await test(
    '01 Registration A',
    '/auth/register', 201, 'POST',
    { email: emailA, password },
    undefined,
    r => Boolean(r.token && r.user?.id),
  );

  // 2. Duplicate email
  await test(
    '02 Duplicate email',
    '/auth/register', 409, 'POST',
    { email: emailA, password },
  );

  // 3. Wrong password
  await test(
    '03 Wrong password',
    '/auth/login', 401, 'POST',
    { email: emailA, password: password + 'wrong' },
  );

  // 4. Correct password
  const login = await test(
    '04 Correct login',
    '/auth/login', 200, 'POST',
    { email: emailA, password },
    undefined,
    r => Boolean(r.token),
  );

  const tokenA = login.token;

  // 5. Request without token
  await test(
    '05 No token',
    '/tasks', 401,
  );

  // 6. Current user
  await test(
    '06 Current user A',
    '/auth/me', 200, 'GET',
    undefined, tokenA,
    r => r.email === emailA,
  );

  // 7. Create project and task
  const project = await test(
    '07a Create project A',
    '/projects', 201, 'POST',
    {
      name: 'Project A',
      description: 'Authorization test',
    },
    tokenA,
  );

  const taskData = {
    title: 'Private task A',
    description: 'Security test',
    status: 'todo',
    priority: 'medium',
    projectId: project.id,
    dueDate: '2026-12-31',
  };

  const task = await test(
    '07b Create task A',
    '/tasks', 201, 'POST',
    taskData, tokenA,
  );

  const b = await test(
    'Setup: Registration B',
    '/auth/register', 201, 'POST',
    { email: emailB, password },
  );

  const tokenB = b.token;

  // 8. Account isolation
  await test(
    '08 Private list B',
    '/tasks', 200, 'GET',
    undefined, tokenB,
    r => Array.isArray(r) && r.length === 0,
  );

  // 9-11. Access to another user's task
  await test(
    '09 Read foreign task',
    `/tasks/${task.id}`, 404,
    'GET', undefined, tokenB,
  );

  await test(
    '10 Update foreign task',
    `/tasks/${task.id}`, 404,
    'PUT', taskData, tokenB,
  );

  await test(
    '11 Delete foreign task',
    `/tasks/${task.id}`, 404,
    'DELETE', undefined, tokenB,
  );

  // 12. Another user's project
  await test(
    '12 Foreign project',
    '/tasks', 404, 'POST',
    taskData, tokenB,
  );

  // 13. Update own task
  await test(
    '13 Update own task',
    `/tasks/${task.id}`, 200, 'PUT',
    {
      ...taskData,
      status: 'done',
      priority: 'high',
    },
    tokenA,
    r => r.status === 'done' && r.priority === 'high',
  );

  // 14. Delete non-empty project
  await test(
    '14 Delete non-empty project',
    `/projects/${project.id}`, 409,
    'DELETE', undefined, tokenA,
  );

  // Additional: forged owner_id on create
  const forged = await test(
    'EXTRA Create with forged owner_id',
    '/tasks', 201, 'POST',
    {
      ...taskData,
      owner_id: b.user.id,
    },
    tokenA,
    r => r.owner_id === a.user.id,
  );

  // Additional: forged owner_id on update
  await test(
    'EXTRA Update with forged owner_id',
    `/tasks/${forged.id}`, 200, 'PUT',
    {
      ...taskData,
      owner_id: b.user.id,
    },
    tokenA,
    r => r.owner_id === a.user.id,
  );

  await test(
    'EXTRA B cannot read forged task',
    `/tasks/${forged.id}`, 404,
    'GET', undefined, tokenB,
  );

  await test(
    'EXTRA Delete own task',
    `/tasks/${forged.id}`, 200,
    'DELETE', undefined, tokenA,
  );

  // 15. Logout
  await test(
    '15 Logout A',
    '/auth/logout', 200,
    'POST', undefined, tokenA,
  );

  // 16. Revoked token
  await test(
    '16 Revoked token',
    '/auth/me', 401,
    'GET', undefined, tokenA,
  );

  // 17. Fake token
  await test(
    '17 Fake token',
    '/tasks', 401,
    'GET', undefined, '0'.repeat(64),
  );

  // Additional: login rate limiting
  const rateEmail = `rate-${suffix}@example.test`;

  for (let i = 1; i <= 5; i++) {
    await test(
      `EXTRA Login attempt ${i}`,
      '/auth/login', 401, 'POST',
      { email: rateEmail, password },
    );
  }

  await test(
    'EXTRA Login attempt 6 blocked',
    '/auth/login', 429, 'POST',
    { email: rateEmail, password },
  );

  // Revoke remaining test sessions
  await test(
    'Cleanup: Logout B',
    '/auth/logout', 200,
    'POST', undefined, tokenB,
  );

  await test(
    'Cleanup: Logout registration session A',
    '/auth/logout', 200,
    'POST', undefined, a.token,
  );

  console.log('\n==============================');
  console.log(`ALL TESTS PASSED: ${passed}`);
  console.log('==============================');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
