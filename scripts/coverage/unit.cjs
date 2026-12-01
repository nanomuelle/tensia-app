const { registerHooks, stripTypeScriptTypes } = require('node:module');
const { fileURLToPath } = require('node:url');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { isSource, instrument } = require('./instrument.cjs');

registerHooks({
  load(url, context, next) {
    if (url.startsWith('file:')) {
      const file = fileURLToPath(url);
      if (file.endsWith('.ts') && isSource(file)) {
        return { format: 'module', source: stripTypeScriptTypes(instrument(file).code), shortCircuit: true };
      }
    }
    return next(url, context);
  },
});
process.on('exit', () => {
  writeFileSync(resolve(process.env.TENSIA_COVERAGE_DIR, 'unit.json'), JSON.stringify(globalThis.__coverage__ ?? {}));
});
