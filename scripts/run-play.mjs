import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const arg = process.argv.find((a, idx) => idx >= 2 && !a.startsWith('-')) || process.env.PLAY || 'ONightDivine';
const playFlag = process.argv.find((a) => a.startsWith('--play='));
const play = playFlag ? playFlag.slice('--play='.length) : arg;

const viteBin = resolve('node_modules', 'vite', 'bin', 'vite.js');
const child = spawn(process.execPath, [viteBin, '--open'], {
  stdio: 'inherit',
  env: { ...process.env, PLAY: play },
});

child.on('exit', (code) => process.exit(code ?? 0));
