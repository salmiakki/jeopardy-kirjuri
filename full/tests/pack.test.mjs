import assert from 'node:assert/strict';
import { test } from 'node:test';
import { split, join, N } from '../pack-parse.mjs';
import { LINES } from './made-up-pack.mjs';

const { themes, questions } = split(LINES.join('\n')), at = (t, v) => questions.find((x) => x.t === t && x.v === v);
test('both themes with their five questions', () => {
  assert.deepEqual(themes.map((t) => t.title), ['1. Кухонная.', '2. Погодная.']);
  assert.deepEqual(questions.map((x) => x.v), [10, 20, 30, 40, 50, 10, 20, 30, 40, 50]);
  assert.ok(questions.every((x) => x.question && x.answer));
});
test('parts of a question', () => {
  assert.equal(at(0, 10).also, 'электрический чайник.');
  assert.equal(at(0, 10).comment, 'свистит не каждый.');
  assert.equal(at(0, 20).form, 'ею.');
  assert.equal(at(0, 30).reject, 'торт.');
  assert.equal(at(0, 40).source, 'выдумано для теста.');
});
test('a part in the middle of a line', () => assert.deepEqual([at(0, 40).answer, at(0, 40).also], ['холодильник.', 'морозильник.']));
test('«Зачёт по смыслу» before the answer is read aloud', () => assert.equal(at(0, 30).question, 'ЕГО режут к чаю. Зачёт по смыслу. Назовите его.'));
test('a note to the host is not in the question', () => assert.deepEqual([at(0, 20).host, at(0, 20).question], ['читать медленно', 'ЕЮ едят суп.']));
test('stress marks stay, on the vowel', () => { assert.equal(at(0, 10).answer, 'ча\u0301йник.'); assert.equal(N('чаи\u0306\u0301ник'), 'ча\u0301йник'); });
test('a word broken at its hyphen', () => assert.deepEqual([join(['кое-', 'где']), join(['двух-', 'и трёхэтажный'])], ['кое-где', 'двух- и трёхэтажный']));
