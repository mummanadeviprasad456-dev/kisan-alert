#!/usr/bin/env node
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

// 1. Verify Node.js >= 18
const major = Number(process.versions.node.split('.')[0]);
if (Number.isNaN(major) || major < 18) {
  console.error(`Error: Node.js 18+ is required (detected ${process.versions.node}).`);
  process.exit(1);
}

// 2. Ensure dependencies are installed on a clean machine
if (!fs.existsSync(path.join(root, 'node_modules'))) {
  console.log('node_modules not found. Installing workspace dependencies...');
  execSync(`${npmCmd} install`, { cwd: root, stdio: 'inherit' });
}

// 3. Bootstrap .env files from .env.example if missing
for (const dir of ['backend', 'frontend']) {
  const envPath = path.join(root, dir, '.env');
  const examplePath = path.join(root, dir, '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(examplePath)) {
    fs.copyFileSync(examplePath, envPath);
    console.log(`Created ${dir}/.env from ${dir}/.env.example (update with your keys if needed).`);
  }
}

console.log('Starting Kisan Alert backend (port 5000) and frontend (port 5173)...');

const children = [];
let shuttingDown = false;

const shutdown = (code = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill(isWin ? undefined : 'SIGTERM');
    }
  }
  process.exit(code);
};

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

const spawnService = (name, script) => {
  const child = spawn(npmCmd, ['run', script], {
    cwd: root,
    stdio: 'inherit',
    shell: isWin,
  });
  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`${name} exited unexpectedly with code ${code}.`);
      shutdown(code || 1);
    }
  });
  children.push(child);
  return child;
};

spawnService('Backend', 'dev:backend');
spawnService('Frontend', 'dev:frontend');

const waitForUrl = async (url, label, timeoutMs = 45000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry until timeout
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${label} did not become ready at ${url} within ${timeoutMs / 1000}s`);
};

try {
  await Promise.all([
    waitForUrl('http://localhost:5000/api/health', 'Backend API'),
    waitForUrl('http://localhost:5173', 'Frontend App'),
  ]);
  console.log('\nKisan Alert is ready!');
  console.log('  Frontend: http://localhost:5173');
  console.log('  Backend:  http://localhost:5000/api/health');
  console.log('Press Ctrl+C to stop both services.\n');
} catch (err) {
  console.error(`\nStartup readiness check failed: ${err.message}`);
  shutdown(1);
}
