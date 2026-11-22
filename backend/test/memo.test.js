const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemo } = require('../lib/memo');

test('a value is kept while it is fresh, loaded again when it is old, and forgotten on request', async () => {
  let time = 1000;
  let loads = 0;
  const memo = createMemo({ now: () => time });
  const load = async () => ++loads;
  assert.equal(await memo.get('a', 500, load), 1);
  assert.equal(await memo.get('a', 500, load), 1); // kept
  time += 499;
  assert.equal(await memo.get('a', 500, load), 1);
  time += 2;
  assert.equal(await memo.get('a', 500, load), 2); // old: loaded again
  memo.forget('a');
  assert.equal(await memo.get('a', 500, load), 3); // forgotten: loaded again
  assert.equal(await memo.get('b', 500, load), 4); // another key
});

test('a switched off memo always loads', async () => {
  let loads = 0;
  const memo = createMemo({ enabled: false });
  await memo.get('a', 500, async () => ++loads);
  await memo.get('a', 500, async () => ++loads);
  assert.equal(loads, 2);
});
