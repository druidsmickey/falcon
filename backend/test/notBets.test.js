const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBetMessage } = require('../lib/betMessage');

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

test('bets that look a little like them are still read', () => {
  assert.equal(items('5-5 2000x90'), 1);
  assert.equal(items('5 5 500x90'), 1);
  assert.equal(items('2 300x90'), 1);
});
