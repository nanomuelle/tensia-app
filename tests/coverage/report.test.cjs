const assert = require('node:assert/strict');
const test = require('node:test');
const { evaluate, mergeSnapshots } = require('../../scripts/coverage/report.cjs');

const summary = Object.fromEntries(
  ['lines', 'statements', 'functions', 'branches'].map(name => [name, { covered: 1, total: 1 }]),
);

test('el resultado solo aprueba contadores exactos y suites correctas', () => {
  assert.equal(evaluate(summary, [0, 0, 0]), true);
  for (const metric of Object.keys(summary)) {
    assert.equal(evaluate({ ...summary, [metric]: { covered: 9999, total: 10000 } }, [0, 0, 0]), false);
  }
  assert.equal(evaluate(summary, [0, 1, 0]), false);
});

const location = {
  start: { line: 1, column: 0 }, end: { line: 1, column: 1 },
};
const file = (path, count) => ({
  path, statementMap: { 0: location }, s: { 0: count },
  fnMap: {}, f: {}, branchMap: {}, b: {},
});

test('la fuente que no se cargó permanece en el denominador', () => {
  const sources = ['src/a.ts', 'src/b.ts'];
  const zero = Object.fromEntries(sources.map(name => [name, file(name, 0)]));
  const result = mergeSnapshots(zero, [{ 'src/a.ts': file('src/a.ts', 1) }]);
  assert.deepEqual(result.files().sort(), sources);
  assert.equal(result.getCoverageSummary().lines.total, 2);
  assert.equal(result.getCoverageSummary().lines.covered, 1);
});

test('un mapa incompatible no se mezcla silenciosamente', () => {
  const source = file('src/a.ts', 0);
  const mismatch = { ...source, statementMap: { 0: { ...location, end: { line: 2, column: 0 } } } };
  assert.throws(() => mergeSnapshots({ [source.path]: source }, [{ [source.path]: mismatch }]), /mapa incompatible/i);
});
