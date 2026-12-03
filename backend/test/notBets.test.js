const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBetMessage, looksLikeBet } = require('../lib/betMessage');

const horses = [];
for (let race = 1; race <= 8; race++) for (let horse = 1; horse <= 12; horse++) horses.push({ raceNum: race, horseNum: horse, horseName: 'H' + race + horse });
const context = { raceNum: 1, runners: 12, horses };
const items = text => parseBetMessage(text, context).length;

test('a time of day is not a bet', () => {
  for (const t of ['23H30', '23H00', '23:30', '23h30', '11.30pm', '9am', '*23H30*']) assert.equal(items(t), 0, t);
});

test('a price that changed is not a bet', () => {
  for (const t of ['5-5 now 2000', '*5-5 now 2000*', 'race 5 horse 5 changed to 2000', '5 5 now 2000']) assert.equal(items(t), 0, t);
});

test('an h between figures is the horse mark of R2H3, and a figure of 0 is no bet', () => {
  const bets = text => parseBetMessage(text, context).filter(looksLikeBet);
  for (const t of ['23H00 500', '23H45 500x90', '23H00 x 90', '2 3 0x90', '3 500x0', '23 0']) assert.equal(bets(t).length, 0, t);
  const [a] = bets('R2H3 500x90');
  assert.deepEqual([a.raceNum, a.horseNum, a.books, a.f500], [2, 3, 500, 90]);
  const [b] = bets('r6h4 @ 200x85');
  assert.deepEqual([b.raceNum, b.horseNum, b.books, b.f500], [6, 4, 200, 85]);
  const [c] = bets('r5h5 2000 x 600');
  assert.deepEqual([c.raceNum, c.horseNum, c.stake, c.odds100], [5, 5, 2000, 600]);
});

test('bets that look a little like them are still read', () => {
  assert.equal(items('5-5 2000x90'), 1);
  assert.equal(items('5 5 500x90'), 1);
  assert.equal(items('2 300x90'), 1);
});
