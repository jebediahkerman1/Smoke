/* Regression tests for the SMOKE Little Learner semantic layer.
   Run from the repository root with: node --test tests/smoke-ai-engine.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = { window: {} };
vm.runInNewContext(fs.readFileSync('smoke-ai-engine.js', 'utf8'), context);
const AI = context.window.SMOKEAI;

function brain(sentences = []) {
  return {
    version: 6, words: {}, next1: {}, next2: {}, starts: {},
    sentences, facts: [], totalWords: 0, totalSentences: 0,
    exposures: 0, answers: 0, history: []
  };
}

test('learns multiple actions and answers what friends do', () => {
  const b = brain();
  AI.learn(b, 'Friends can help one another. Friends laugh at a funny joke.');
  const result = AI.answer(b, 'what do friends do');
  assert.equal(result.known, true);
  assert.match(result.answer, /friends can help one another/);
  assert.match(result.answer, /friends laugh at a funny joke/);
});

test('answers a quantity question from an explicit learned fact', () => {
  const b = brain();
  AI.learn(b, 'People have two noses.');
  const result = AI.answer(b, 'How many noses do people have?');
  assert.equal(result.known, true);
  assert.match(result.answer, /two noses/);
});

test('answers an action question for a multiword subject', () => {
  const b = brain();
  AI.learn(b, 'The quick brown fox jumps over the lazy dog.');
  const result = AI.answer(b, 'What did the quick brown fox do?');
  assert.equal(result.known, true);
  assert.match(result.answer, /jumps over the lazy dog/);
});

test('migrates old sentence memories into relationship facts', () => {
  const b = brain(['friends can help one another .', 'people have two noses .']);
  const result = AI.answer(b, 'what do friends do');
  assert.equal(result.known, true);
  assert.match(result.answer, /help one another/);
  assert.ok(b.facts.length >= 2);
});

test('does not invent an answer when the relationship is unknown', () => {
  const b = brain();
  const result = AI.answer(b, 'what do friends do');
  assert.equal(result.known, false);
  assert.equal(result.guess, false);
});
