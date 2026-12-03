const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBetMessage, looksLikeBet } = require('../lib/betMessage');

const names = ['BABYLON', 'GLOBAL DOLLAR', 'CANFORD CLUB', 'PRINCE OF EGYPT', 'NORDIC PRINCE', 'KOLA TONIC'];
const horses = [];
names.forEach((n, i) => horses.push({ raceNum: 1, horseNum: i + 1, horseName: n }));
const context = { raceNum: 1, runners: 6, horses };
const bets = text => parseBetMessage(text, context).filter(looksLikeBet).length;

test('a price list with horse names is not bets', () => {
  const list = ['RACE 1', '1. PRINCE OF EGYPT 655', '2. CANFORD CLUB 320', '3. BABYLON 2100', '4. NORDIC PRINCE 455', '5. GLOBAL DOLLAR 5200', '6. KOLA TONIC 1600', 'RACE 2', '1. BABYLON 700', '2. KOLA TONIC 500'];
  assert.equal(bets(list.join('\n')), 0);
  assert.equal(bets(list.filter(l => !/^RACE/.test(l)).join('\n')), 0);
  assert.equal(bets(list.map(l => l.replace(/^(\d)\. /, '$1 ')).join('\n')), 0);
});

test('bets with horse names are still bets, also several in one message', () => {
  assert.equal(bets('3. BABYLON 2100'), 1);
  assert.equal(bets('BABYLON 500x90\nKOLA TONIC 300x85'), 2);
  assert.equal(bets('3 BABYLON 500\n5 GLOBAL DOLLAR 300\n2 CANFORD CLUB 200\n6 KOLA TONIC 100'), 4);
});
