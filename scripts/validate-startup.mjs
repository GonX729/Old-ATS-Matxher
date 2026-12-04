import { createRequire } from 'node:module';
import { validateStartupConfig } from '../lib/server/startup.js';

const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve('next/package.json'));
const nextEnv = nextRequire('@next/env');

nextEnv.loadEnvConfig(process.cwd(), false);
validateStartupConfig(process.env, { demo: process.argv.includes('--demo') });
