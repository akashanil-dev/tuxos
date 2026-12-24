// Run only against the isolated staging copy. The test writes a disposable account.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
const [socketPath, stateFile, mode] = process.argv.slice(2);
assert.ok(socketPath?.includes('/staging/'));
const account = mode === 'create'
  ? { username: 'check' + randomBytes(6).toString('hex'), password: randomBytes(24).toString('hex') }
  : JSON.parse(readFileSync(stateFile, 'utf8'));
let cookie = '';
async function call(path, method = 'GET', data, status = 200) {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, path: '/api/' + path, method, headers: {
      'Content-Type': 'application/json', Cookie: cookie,
    } }, res => {
      let body = '';
      res.on('data', part => body += part);
      res.on('end', () => {
        if (res.statusCode !== status) return reject(new Error(path + ' returned ' + res.statusCode));
        if (res.headers['set-cookie']) {
          const header = res.headers['set-cookie'][0];
          assert.match(header, /HttpOnly/i);
          assert.match(header, /Secure/i);
          cookie = header.split(';')[0];
        }
        resolve(JSON.parse(body));
      });
    });
    req.on('error', reject);
    req.end(JSON.stringify(data));
  });
}
const data = JSON.stringify({snapshot:{version:2}, test:'Coolify restore'});
await call('save', 'GET', undefined, 401);
if (mode === 'create') {
  writeFileSync(stateFile, JSON.stringify(account), { mode: 0o600, flag: 'wx' });
  await call('auth/register', 'POST', account, 201);
  await call('save', 'PUT', { data, version: 0 });
  await call('auth/logout', 'POST', {});
}
await call('auth/login', 'POST', account);
assert.equal((await call('auth/me')).username, account.username);
assert.deepEqual(await call('save'), { data, version: 1 });
await call('save', 'PUT', { data, version: 0 }, 409);
await call('save', 'PUT', { data: '{"snapshot":{"version":1}}', version: 1 }, 409);
await call('auth/logout', 'POST', {});
await call('auth/me', 'GET', undefined, 401);
console.log('Verified account, secure cookie, saved progress, version conflicts, downgrade protection and logout.');
