const test = require('node:test');
const assert = require('node:assert/strict');
const health = require('../lib/browserHealth');

const MIN = 60 * 1000;

test('the memory left is read from /proc/meminfo, and nothing is made up when it cannot be read', () => {
  const text = 'MemTotal:        4007936 kB\nMemFree:          417792 kB\nMemAvailable:    2262016 kB\nBuffers:           30444 kB\n';
  assert.equal(health.parseAvailableMb(text), 2209);
  assert.equal(health.parseAvailableMb('nothing'), null);
  assert.equal(health.availableMemoryMb(() => { throw new Error('no such file'); }), null);
  assert.equal(health.availableMemoryMb(() => text), 2209);
});

test('the limits can be set or switched off in the environment', () => {
  assert.deepEqual(health.limits({}), { lowMb: 500, bigMb: 700, maxMb: 2200 });
  assert.deepEqual(health.limits({ WHATSAPP_LOW_MEMORY_MB: '650', WHATSAPP_LOGIN_RESTART_MB: '900' }), { lowMb: 650, bigMb: 900, maxMb: 2200 });
  assert.deepEqual(health.limits({ WHATSAPP_LOW_MEMORY_MB: 'off', WHATSAPP_LOGIN_RESTART_MB: 'off', WHATSAPP_MAX_BROWSER_MB: 'off' }), { lowMb: null, bigMb: null, maxMb: null });
  assert.deepEqual(health.limits({ WHATSAPP_LOW_MEMORY_MB: 'abc' }), { lowMb: 500, bigMb: 700, maxMb: 2200 });
});

test('the watchdog restarts the browser when the memory is low, but not again and again', () => {
  const act = (availableMb, sinceStartMs, lowMb = 500) => health.watchdogAction({ availableMb, lowMb, sinceStartMs });
  assert.equal(act(541, 5 * 60 * MIN), 'none');
  assert.equal(act(480, 5 * 60 * MIN), 'restart');
  assert.equal(act(480, 2 * MIN), 'warn'); // it was started a moment ago: the browser is not what uses the memory
  assert.equal(act(null, 5 * 60 * MIN), 'none'); // not readable (not Linux)
  assert.equal(act(100, 5 * 60 * MIN, null), 'none'); // switched off
});

test('the watchdog also restarts a browser that has grown too big, whatever the memory of the server', () => {
  const act = (browserMb, sinceStartMs, maxMb = 2200) => health.watchdogAction({ availableMb: 2000, lowMb: 500, browserMb, maxMb, sinceStartMs });
  assert.equal(act(1900, 5 * 60 * MIN), 'none');
  assert.equal(act(2300, 5 * 60 * MIN), 'restart');
  assert.equal(act(2300, 3 * MIN), 'warn'); // just started: restarting again would not help
  assert.equal(act(null, 5 * 60 * MIN), 'none'); // size not readable
  assert.equal(act(9000, 5 * 60 * MIN, null), 'none'); // switched off
  assert.equal(health.limits({}).maxMb, 2200);
  assert.equal(health.limits({ WHATSAPP_MAX_BROWSER_MB: '1800' }).maxMb, 1800);
  assert.equal(health.limits({ WHATSAPP_MAX_BROWSER_MB: 'off' }).maxMb, null);
});

test('a login restarts a big browser, but never a small one, nor one that was started lately', () => {
  const act = (browserMb, sinceStartMs, bigMb = 700) => health.loginAction({ browserMb, bigMb, sinceStartMs });
  assert.equal(act(900, 5 * 60 * MIN), 'restart');
  assert.equal(act(500, 5 * 60 * MIN), 'none'); // small
  assert.equal(act(900, 60 * MIN), 'none'); // started an hour ago: logins of every hour must not restart it
  assert.equal(act(null, 5 * 60 * MIN), 'none');
  assert.equal(act(900, 5 * 60 * MIN, null), 'none');
});

test('the size of the browser is the processes on the session folder and what they started', () => {
  const session = '/root/Phantom/itb/2027/backend/.wwebjs_auth/session-itb-whatsapp-client';
  const ps = [
    '  1431     1  72000 node /root/Cumbre/itb/backend/server.js',
    '  4770     1 130000 /root/chrome --user-data-dir=' + session + ' --no-zygote',
    '  4796  4770  51000 /root/chrome --type=utility',
    '  4835  4770  77000 /root/chrome --type=gpu-process',
    '  4854  4770 518000 /root/chrome --type=renderer',
    '  5000  4854  10000 /root/chrome --type=utility-child',
    '  1444     1  66000 node /root/Detori/itb/2027/backend/server.js',
  ].join('\n');
  assert.equal(health.browserMbFromPs(ps, session), Math.round((130000 + 51000 + 77000 + 518000 + 10000) / 1024));
  assert.equal(health.browserMbFromPs(ps, '/somewhere/else'), null);
  assert.equal(health.browserMbFromPs('', session), null);
});

test('a login and the Read messages switch reach what listens, and a failing listener does no harm', async () => {
  const seen = [];
  health.on('login', () => seen.push('login'));
  health.on('login', () => { throw new Error('broken listener'); });
  health.on('reading', value => seen.push('reading ' + value));
  health.emit('login');
  health.emit('reading', false);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(seen.sort(), ['login', 'reading false']);
});
