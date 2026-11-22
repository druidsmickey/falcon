const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBetMessage, parseOddsList, looksLikeBet } = require('../lib/betMessage');

const horses = [];
for (let race = 1; race <= 8; race++) for (let horse = 1; horse <= 12; horse++) horses.push({ raceNum: race, horseNum: horse, horseName: 'H' + race + horse });
const context = { raceNum: 1, runners: 12, horses };
const lines = ['r1', '1 300', '2 500', '3 2000', '4 600', '5 4000'];
const bets = text => parseBetMessage(text, context).filter(looksLikeBet).length;

test('an odds list is a list however the phone wrote it: invisible marks, other spaces and line breaks, other headers', () => {
  const variants = {
    'a direction mark in front': '‎' + lines.join('\n'),
    'a direction mark on every line': lines.map(l => '‎' + l).join('\n'),
    'a non-breaking space': lines.map(l => l.replace(' ', ' ')).join('\n'),
    'a zero width space': lines.map(l => l.replace(' ', '​ ')).join('\n'),
    'line separators': lines.join(' '),
    'carriage returns only': lines.join('\r'),
    'a dash': lines.map(l => l.replace(' ', ' - ')).join('\n'),
    'a full stop after each line': lines.map(l => l + '.').join('\n'),
    'a colon after the race': ['r1:', ...lines.slice(1)].join('\n'),
    'the word race': ['Race 1', ...lines.slice(1)].join('\n'),
    'bold marks': ['*r1*', ...lines.slice(1)].join('\n'),
    'a title': ['Odds', ...lines].join('\n'),
    'digits of another alphabet': lines.join('\n').replace(/\d/g, d => String.fromCharCode(0x0660 + Number(d))),
  };
  for (const [name, text] of Object.entries(variants)) {
    assert.ok(parseOddsList(text), `${name}: not read as a list`);
    assert.equal(bets(text), 0, `${name}: read as bets`);
  }
});

test('bets with an invisible mark in front are still read, and a list with a line that is no odds is not made a list', () => {
  assert.equal(bets('‎22 500x90\n3 200x85'), 2);
  assert.equal(parseOddsList(['r1', '1 300', 'hello there'].join('\n')), null);
});
