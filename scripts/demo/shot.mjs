// A screenshot of a console signed in as the demo login: `node shot.mjs <consoleUrl> <out.png> [clipWidth]`.
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { login } from './api.mjs';

const require = createRequire(join(process.env.PLAYWRIGHT_DIR || join(homedir(), '.mycroft/dev/demo-tools'), 'package.json'));
const { chromium } = require('playwright');
const [base, out, clip] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
await page.goto(`${base}/login`);
const { email, password } = login();
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password').fill(password);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL(/\/console/);
await page.waitForTimeout(4000);
await page.screenshot({ path: out, ...(clip ? { clip: { x: 0, y: 0, width: Number(clip), height: 700 } } : {}) });
await browser.close();
