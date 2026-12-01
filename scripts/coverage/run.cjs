const { spawnSync } = require('node:child_process');
const { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { createContext } = require('istanbul-lib-report');
const reports = require('istanbul-reports');
const { instrument } = require('./instrument.cjs');
const { evaluate, mergeSnapshots } = require('./report.cjs');

const reportOnly = process.argv.includes('--report-only');
const output = resolve('coverage');
mkdirSync(output, { recursive: true });
const staging = mkdtempSync(resolve(output, 'run-'));
const env = { ...process.env, TENSIA_COVERAGE_DIR: staging, TENSIA_COVERAGE_BUILD: resolve(staging, 'preview') };

function run(label, args, extraEnv = {}) {
  console.log(`\n=== ${label} ===`);
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env: { ...env, ...extraEnv } });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

try {
  const suites = [];
  const playwright = require.resolve('@playwright/test/cli');
  const vite = resolve(require.resolve('vite/package.json'), '../bin/vite.js');
  const unitTests = readdirSync('tests').filter(name => name.endsWith('.test.ts')).map(name => resolve('tests', name));
  suites.push(run('Node', ['--require', './scripts/coverage/unit.cjs', '--test', '--test-isolation=none', ...unitTests]));
  suites.push(run('E2E', [playwright, 'test'], { TENSIA_COVERAGE_SUITE: 'e2e' }));
  const build = run('Build PWA instrumentado', [vite, 'build', '--outDir', env.TENSIA_COVERAGE_BUILD]);
  suites.push(build || run('PWA', [playwright, 'test', '--config=playwright.pwa.config.ts'], {
    TENSIA_COVERAGE_SUITE: 'pwa',
  }));

  const sources = {};
  for (const name of readdirSync('src', { recursive: true }).filter(name => /\.tsx?$/.test(name))) {
    const { counters } = instrument(resolve('src', name));
    sources[counters.path] = JSON.parse(JSON.stringify(counters));
  }
  const snapshots = readdirSync(staging).filter(name => name.endsWith('.json'));
  for (const suite of ['unit', 'e2e', 'pwa']) {
    if (!snapshots.some(name => name === 'unit.json' && suite === 'unit' || name.startsWith(`${suite}-`))) {
      console.error(`No hay datos de cobertura de ${suite}.`);
      suites[['unit', 'e2e', 'pwa'].indexOf(suite)] ||= 1;
    }
  }
  const result = mergeSnapshots(sources, snapshots.map(name => JSON.parse(readFileSync(resolve(staging, name), 'utf8'))));
  writeFileSync(resolve(output, 'coverage-final.json'), JSON.stringify(result, null, 2));
  reports.create('text').execute(createContext({ coverageMap: result }));
  const summary = result.getCoverageSummary().toJSON();
  for (const metric of ['lines', 'statements', 'functions', 'branches']) {
    console.log(`${metric}: ${summary[metric].covered}/${summary[metric].total}`);
  }
  const passed = evaluate(summary, suites);
  console.log(`Suites (Node/E2E/PWA): ${suites.join('/')}. Umbral estricto: ${passed ? 'aprobado' : 'no aprobado'}.`);
  if (!reportOnly && !passed) process.exitCode = 1;
} finally {
  rmSync(staging, { recursive: true, force: true });
}
