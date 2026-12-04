import { readFileSync } from 'node:fs';
import { ProfileSchema } from '../lib/resume/schema.js';
export const loadProfile = (name) => ProfileSchema.parse(JSON.parse(readFileSync(new URL(`../fixtures/profiles/${name}.json`, import.meta.url), 'utf8')));
export const loadJobText = (name) => readFileSync(new URL(`../fixtures/jobs/${name}.txt`, import.meta.url), 'utf8');
export const loadFixture = (p) => readFileSync(new URL(`../fixtures/${p}`, import.meta.url), 'utf8');
