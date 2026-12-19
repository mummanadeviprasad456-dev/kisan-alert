import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = process.cwd();
const run = (cmd, args) => {
  console.log(`\n=== Running: ${cmd} ${args.join(' ')} ===`);
  execFileSync(cmd, args, { cwd: root, stdio: 'inherit' });
};

run('node', ['backend/scripts/testR1Alerts.mjs']);
run('node', ['backend/scripts/testR3Voice.mjs']);
run('node', ['backend/scripts/testR4Security.mjs']);
run('node', ['backend/scripts/testR5Accessibility.mjs']);
run('node', ['backend/scripts/testDiseaseQuality.mjs']);
run('node', ['backend/scripts/evaluateDiseaseModel.mjs', '--self-test']);
run('node', ['backend/scripts/perfNfr1.mjs']);
run('node', ['backend/scripts/testNfr3E2E.mjs']);
run('node', ['--test', 'backend/scripts/testNfr2Unit.mjs']);

console.log('\nALL 9 KISAN ALERT REGRESSION, E2E, PERFORMANCE & UNIT SUITES PASSED');
