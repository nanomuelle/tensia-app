const { isDeepStrictEqual } = require('node:util');
const { createCoverageMap } = require('istanbul-lib-coverage');

const metrics = ['lines', 'statements', 'functions', 'branches'];

function evaluate(summary, suites) {
  return suites.length === 3 && suites.every(code => code === 0)
    && metrics.every(name => summary[name].covered === summary[name].total);
}

function mergeSnapshots(sources, snapshots) {
  const result = createCoverageMap(structuredClone(sources));
  for (const snapshot of snapshots) {
    for (const [path, entry] of Object.entries(snapshot)) {
      if (!sources[path] || !['statementMap', 'fnMap', 'branchMap'].every(
        key => isDeepStrictEqual(sources[path][key], entry[key]),
      )) throw new Error(`Mapa incompatible: ${path}`);
    }
    result.merge(snapshot);
  }
  return result;
}

module.exports = { evaluate, mergeSnapshots };
