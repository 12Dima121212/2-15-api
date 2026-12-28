import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base = 'http://127.0.0.1:8787/api';
let count = 0;
async function call(path, method, data, token, expected = 200) {
  const response = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(data)
  });
  const value = await response.json();
  assert.equal(response.status, expected, path + ' ' + (value.error || ''));
  console.log(++count, method, path, response.status);
  return value;
}
const register = () => call('/auth/register','POST',
  {email: randomUUID()+'@example.test', password:randomUUID()+'Ab9!'},null,201);
const a = await register(), b = await register();
const task = await call('/tasks','POST',{ title:'Тест версії' },a.token,201);
const path = '/tasks/' + task.id;
const patch = (status, version, code=200, token=a.token) =>
  call(path+'/status','PATCH',{status,version},token,code);
async function check(status,version) {
  const t = await call(path,'GET',undefined,a.token);
  assert.deepEqual([t.status,t.status_version],[status,version]);
}
await check('todo',0);
await patch('in_progress',0);
await check('in_progress',1);
await patch('in_progress',0);
await check('in_progress',1);
await patch('done',0,409);
await patch('done',1,404,b.token);
await patch('done',1,401,null);
await patch('bad',1,400);
await patch('done',-1,400);
await patch('done','1',400);
await call(path+'/status','GET',undefined,a.token,405);
await check('in_progress',1);
await call(path,'PUT',{title:task.title,status:'in_progress',description:'Тільки опис'},a.token);
await check('in_progress',1);
await call(path,'PUT',{title:task.title,status:'done'},a.token);
await check('done',2);
await call(path,'DELETE',undefined,a.token);
await patch('todo',2,404);
console.log('Status checks passed. HTTP requests:',count);
