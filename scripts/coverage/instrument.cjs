const { createInstrumenter } = require('istanbul-lib-instrument');
const { relative } = require('node:path');
const { readFileSync } = require('node:fs');

const sourceName = file => relative(process.cwd(), file).replaceAll('\\', '/');
const isSource = file => /^src\/.*\.tsx?$/.test(sourceName(file));

function instrument(file, source = readFileSync(file, 'utf8')) {
  const runner = createInstrumenter({ esModules: true, parserPlugins: ['typescript', 'jsx'] });
  const code = runner.instrumentSync(source, sourceName(file));
  return { code, counters: runner.lastFileCoverage() };
}

function coveragePlugin() {
  return {
    name: 'tensia-coverage',
    enforce: 'pre',
    transform(code, id) {
      if (!isSource(id)) return;
      if (code !== readFileSync(id, 'utf8')) throw new Error(`La fuente ya se transformó: ${id}`);
      return instrument(id, code).code;
    },
  };
}

module.exports = { isSource, instrument, coveragePlugin };
