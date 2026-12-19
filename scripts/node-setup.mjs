#!/usr/bin/env node
// Make this machine ready to run Mycroft's sessions, and say what is missing.
//
//   node scripts/node-setup.mjs           check, and make Mycroft's own folders
//   node scripts/node-setup.mjs --trust   also record, in Claude Code's own
//                                         config, that Mycroft's workspace root
//                                         is trusted
//
// The trust entry is the same thing as running `claude` in the folder once and
// accepting its prompt: it lets Claude Code start sessions there, and in every
// thread folder under it, without asking. It is written only with --trust, by
// the person running this, because it is their decision about their machine.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const trust = process.argv.includes('--trust');
const home = homedir();
const mycroftHome = process.env.MYCROFT_HOME || join(home, '.mycroft');
const root = process.env.MYCROFT_WORKSPACES || join(mycroftHome, 'workspaces');
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const claudeConfig = join(home, '.claude.json');

let missing = 0;
const say = (state, what, how) => {
  if (state === 'missing') missing += 1;
  console.log(`${state.padEnd(8)}${what}${how ? `\n        ${how}` : ''}`);
};
const run = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
};

// Claude Code itself, and its login. Logging in is the one step only a person can do.
const version = run('claude', ['--version']);
if (version) say('ok', `Claude Code is installed (${version}).`);
else say('missing', 'Claude Code is not installed or not on PATH.', 'Install it, then run this again.');
if (version) {
  let loggedIn = false;
  try {
    loggedIn = JSON.parse(run('claude', ['auth', 'status']) ?? '{}').loggedIn === true;
  } catch {}
  if (loggedIn) say('ok', 'Claude Code is logged in.');
  else say('missing', 'Claude Code is not logged in.', 'Run `claude` once and log in. Only you can do this.');
}

// Mycroft's own folders.
if (existsSync(root)) say('ok', `The workspace root exists: ${root}`);
else {
  mkdirSync(root, { recursive: true });
  say('made', `The workspace root: ${root}`);
}

// How sessions reach Mycroft: the node's address and token, read by the plugin's hooks.
const nodeEnv = join(mycroftHome, 'node.env');
const names = existsSync(nodeEnv)
  ? readFileSync(nodeEnv, 'utf8').split('\n').map((line) => line.split('=')[0].trim())
  : [];
const lacking = ['MYCROFT_URL', 'MYCROFT_TOKEN'].filter((name) => !names.includes(name));
if (lacking.length === 0) say('ok', `The node's address and token are in ${nodeEnv}.`);
else say('missing', `${nodeEnv} lacks ${lacking.join(' and ')}.`, 'Sessions cannot report to Mycroft without them.');

const plugin = process.env.MYCROFT_CLAUDE_PLUGIN_DIR || join(repo, 'claude-plugin', 'plugins', 'mycroft-bridge');
if (existsSync(join(plugin, 'hooks', 'hooks.json'))) say('ok', `Mycroft's Claude Code plugin is at ${plugin}.`);
else say('missing', `Mycroft's Claude Code plugin is not at ${plugin}.`, 'Set MYCROFT_CLAUDE_PLUGIN_DIR to where it is.');

// Trust for the workspace root.
let config = null;
try {
  config = JSON.parse(readFileSync(claudeConfig, 'utf8'));
} catch {}
const trusted = config?.projects?.[root]?.hasTrustDialogAccepted === true;
if (trusted) say('ok', 'Claude Code trusts the workspace root.');
else if (!trust)
  say(
    'missing',
    'Claude Code has not been told to trust the workspace root.',
    `Run this again with --trust, or run \`claude\` once in ${root} and accept its prompt.`,
  );
else if (config === null)
  say('missing', `${claudeConfig} could not be read.`, 'Run `claude` once so it exists, then run this again.');
else {
  // Claude Code rewrites this file while it runs, so read it again at the last
  // moment, change the one entry, and swap the file in whole. A copy is kept.
  const backup = `${claudeConfig}.before-mycroft`;
  copyFileSync(claudeConfig, backup);
  const fresh = JSON.parse(readFileSync(claudeConfig, 'utf8'));
  fresh.projects = fresh.projects ?? {};
  fresh.projects[root] = { ...(fresh.projects[root] ?? {}), hasTrustDialogAccepted: true };
  const next = `${claudeConfig}.mycroft-tmp`;
  writeFileSync(next, JSON.stringify(fresh, null, 2), { mode: 0o600 });
  renameSync(next, claudeConfig);
  say('made', 'The trust entry for the workspace root.', `The file as it was is kept at ${backup}.`);
}

console.log(missing === 0 ? '\nThis machine is ready.' : `\n${missing} thing${missing === 1 ? '' : 's'} to sort out.`);
process.exit(missing === 0 ? 0 : 1);
