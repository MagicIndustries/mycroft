// Mycroft bus tools for a Claude Code session. Reads the node address and token from ~/.mycroft/node.env.
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import fs from "node:fs";
import os from "node:os";
const env = Object.fromEntries((() => { try { return fs.readFileSync(os.homedir() + "/.mycroft/node.env", "utf8"); } catch { return ""; } })().split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const BRIDGE = (env.MYCROFT_URL ?? "http://127.0.0.1:4577/node") + "/bridge";
const headers = { "content-type": "application/json", "x-mycroft-token": env.MYCROFT_TOKEN ?? "" };
const sessionId = process.env.CLAUDE_CODE_SESSION_ID ?? null;
const post = (path, body) => fetch(BRIDGE + path, { method: 'POST', headers, body: JSON.stringify(body) }).then((r) => r.text()).then((t) => (t ? JSON.parse(t) : {}));

const mcp = new Server({ name: 'mycroft', version: '0.0.1' }, {
  capabilities: { tools: {} },
  instructions: 'Mycroft bus. Messages from the orchestrator and other sessions arrive wrapped in <mycroft-message from="...">. Reply to a sender with send_message. Use report_result when you finish a task Mycroft gave you.',
});
const tools = [
  { name: 'send_message', description: 'Send a message to another session (by name) or to the orchestrator ("mycroft").', inputSchema: { type: 'object', properties: { to: { type: 'string' }, text: { type: 'string' } }, required: ['to', 'text'] } },
  { name: 'report_result', description: 'Report the result of a task to Mycroft.', inputSchema: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'] } },
  { name: 'note_progress', description: 'Record in one line where your work stands, for the operator\'s handover. Call it when you finish a piece of work or are about to stop.', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'list_access', description: 'List the outside credentials (secrets) Mycroft holds for this project, and which of them this session has been granted. Values are never shown.', inputSchema: { type: 'object', properties: {} } },
  { name: 'request_access', description: 'Ask the operator for a secret this session has not been granted. Give the secret name from list_access and the reason. Ask for the lowest level that does the job. The answer arrives later as a message.', inputSchema: { type: 'object', properties: { secret: { type: 'string' }, reason: { type: 'string' } }, required: ['secret', 'reason'] } },
  { name: 'run_with_secret', description: 'Have Mycroft run a shell command in this session\'s folder with a granted secret placed in one environment variable. The value is removed from the output. Use this instead of reading credentials from files.', inputSchema: { type: 'object', properties: { secret: { type: 'string' }, env: { type: 'string', description: 'Environment variable name the command reads, in capitals.' }, command: { type: 'string' } }, required: ['secret', 'env', 'command'] } },
  { name: 'list_parts', description: 'List the instruction parts (rules, notes, skills, agent definitions, playbooks) Mycroft holds for this session, by name. Rules and notes were given at start; the rest are read with get_part. Look for a playbook before a deployment, a release, or work with an outside service.', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_part', description: 'Read one instruction part by name, for example a skill before doing the work it covers.', inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } },
  { name: 'propose_part', description: 'Propose a new instruction part, or a new text for one that exists (a playbook, skill or rule that is wrong, out of date or missing). You cannot change parts yourself: the operator reads the proposal and decides, and you get a message with the answer. Send the WHOLE new text, not a diff, and say in the note what was wrong and how you found out. Write a playbook after doing something that will be done again (a deployment, a release, setting up a service) and that had steps a newcomer would not guess.', inputSchema: { type: 'object', properties: { name: { type: 'string', description: 'The part name from list_parts, or a new kebab-case name.' }, body: { type: 'string', description: 'The whole text.' }, note: { type: 'string', description: 'Why: what was wrong or missing.' }, title: { type: 'string', description: 'For a new part: a few words saying what it is.' }, summary: { type: 'string', description: 'One line saying when to use it.' }, kind: { type: 'string', enum: ['playbook', 'skill', 'rule', 'notes', 'reference', 'agent'], description: 'For a new part.' } }, required: ['name', 'body', 'note'] } },
  { name: 'list_deploy_targets', description: 'List where this project can be deployed through Mycroft (for example its test and production environments), whether a deployment there waits for the operator, and which playbook to read first.', inputSchema: { type: 'object', properties: {} } },
  { name: 'request_deploy', description: 'Ask Mycroft to deploy a pushed branch or tag of this project to one of its deploy targets. Mycroft does the deployment itself and holds the credentials: never deploy by ssh, by pushing to a deploy branch, or with a cloud command line. The result arrives later as a message.', inputSchema: { type: 'object', properties: { target: { type: 'string', description: 'The target name, from list_deploy_targets.' }, ref: { type: 'string', description: 'A branch or tag that is pushed.' }, reason: { type: 'string', description: 'What is being deployed and why now.' } }, required: ['target', 'ref', 'reason'] } },
  { name: 'deploy_status', description: 'How a deployment you asked for stands, with the end of its log.', inputSchema: { type: 'object', properties: { id: { type: 'number' } }, required: ['id'] } },
  { name: 'record_decision', description: 'Record a decision in the project\'s decision log, at the moment you make it. Use it whenever you settle how something is done or how the product behaves: an architecture decision (also when you write an ADR), a new rule or convention, a product behaviour, a process, or an ASSUMPTION you are working from that the operator has not stated. It does not ask permission; it puts the decision where the operator reviews it, so a wrong assumption is caught before it hardens into a rule. One decision per call. Not for routine implementation detail.', inputSchema: { type: 'object', properties: { title: { type: 'string', description: 'The decision in one line.' }, kind: { type: 'string', enum: ['architecture', 'rule', 'product', 'process', 'assumption'] }, decision: { type: 'string', description: 'What was decided, stated so it can be checked.' }, context: { type: 'string', description: 'What forced the decision, and the options not taken.' }, consequences: { type: 'string', description: 'What follows from it.' }, source: { type: 'string', description: 'Where it is written down, if anywhere: a file path, a commit, an issue.' } }, required: ['title', 'kind', 'decision'] } },
  { name: 'list_decisions', description: 'Read this project\'s decision log: what has been decided, and which decisions the operator confirmed or marked wrong. Read it before deciding something that may already be settled.', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_projects', description: 'List the other projects Mycroft knows, which you can ask work of with request_work.', inputSchema: { type: 'object', properties: {} } },
  { name: 'request_work', description: 'Ask for work to be done in ANOTHER project (for example a change to a framework or library this project uses). Use this instead of editing another repo or writing a ticket into it. Mycroft has a session of that project do it and sends you the result as a message. Say exactly what is wanted and why, and what you need back (a version, a tag, a commit).', inputSchema: { type: 'object', properties: { project: { type: 'string', description: 'The project name, from list_projects.' }, title: { type: 'string', description: 'One line saying what is wanted.' }, body: { type: 'string', description: 'The full request.' } }, required: ['project', 'title', 'body'] } },
  { name: 'finish_work', description: 'Only for a session Mycroft started to do a work request: report how it ended, so the session that asked is told.', inputSchema: { type: 'object', properties: { id: { type: 'number' }, result: { type: 'string', description: 'What changed and what the asker should take (version, tag, branch, commit); or why it was not done.' }, failed: { type: 'boolean' } }, required: ['id', 'result'] } },
  { name: 'repo_setup', description: 'How to make this folder runnable (toolchain, install, checks) and which of the tools it needs are missing on this machine. Call it before installing dependencies or when a build tool is not found.', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_connections', description: 'List the outside services (for example customer.io, Sentry) this project may use through Mycroft: the command for each, which credentials exist at which level, and how to use them. Call it before touching an outside service.', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_sessions', description: 'List sessions known to Mycroft.', inputSchema: { type: 'object', properties: {} } },
];
const me = sessionId;
mcp.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
mcp.setRequestHandler(CallToolRequestSchema, async (req) => {
  const a = req.params.arguments ?? {};
  let out;
  if (req.params.name === 'send_message') out = a.to === 'mycroft' ? await post('/reports', { kind: 'message', from: me, text: a.text }) : await post('/messages', { to: a.to, from: me, text: a.text });
  else if (req.params.name === 'report_result') out = await post('/reports', { kind: 'result', from: me, text: a.summary });
  else if (req.params.name === 'note_progress') out = await post('/notes', { from: me, text: String(a.text ?? '').slice(0, 500) });
  else if (req.params.name === 'list_access') out = await post('/access/list', { from: me });
  else if (req.params.name === 'request_access') out = await post('/access/requests', { from: me, secret: a.secret, reason: String(a.reason ?? '').slice(0, 500) });
  else if (req.params.name === 'run_with_secret') out = await post('/access/run', { from: me, secret: a.secret, env: a.env, command: a.command });
  else if (req.params.name === 'list_parts') out = await post('/parts/list', { from: me });
  else if (req.params.name === 'get_part') { const r = await post('/parts/read', { from: me, name: a.name }); return { content: [{ type: 'text', text: r.text ?? JSON.stringify(r) }] }; }
  else if (req.params.name === 'propose_part') out = await post('/parts/propose', { from: me, name: a.name, body: a.body, note: String(a.note ?? '').slice(0, 2000), ...(a.title ? { title: String(a.title).slice(0, 200) } : {}), ...(a.summary ? { summary: String(a.summary).slice(0, 500) } : {}), ...(a.kind ? { kind: a.kind } : {}) });
  else if (req.params.name === 'list_deploy_targets') { const r = await post('/deploy/targets', { from: me }); return { content: [{ type: 'text', text: r.text ?? JSON.stringify(r) }] }; }
  else if (req.params.name === 'request_deploy') out = await post('/deploy/requests', { from: me, target: a.target, ref: a.ref, reason: String(a.reason ?? '').slice(0, 1000) });
  else if (req.params.name === 'deploy_status') { const r = await post('/deploy/status', { from: me, id: a.id }); return { content: [{ type: 'text', text: r.text ?? JSON.stringify(r) }] }; }
  else if (req.params.name === 'record_decision') out = await post('/decisions', { from: me, title: String(a.title ?? '').slice(0, 200), kind: a.kind, decision: a.decision, ...(a.context ? { context: a.context } : {}), ...(a.consequences ? { consequences: a.consequences } : {}), ...(a.source ? { source: String(a.source).slice(0, 500) } : {}) });
  else if (req.params.name === 'list_decisions') { const r = await post('/decisions/list', { from: me }); return { content: [{ type: 'text', text: r.text ?? JSON.stringify(r) }] }; }
  else if (req.params.name === 'list_projects') out = await post('/work/projects', { from: me });
  else if (req.params.name === 'request_work') out = await post('/work/requests', { from: me, project: a.project, title: String(a.title ?? '').slice(0, 200), body: a.body });
  else if (req.params.name === 'finish_work') out = await post('/work/finish', { from: me, id: a.id, result: a.result, failed: a.failed === true });
  else if (req.params.name === 'repo_setup') { const r = await post('/repo/setup', { from: me }); return { content: [{ type: 'text', text: r.text ?? JSON.stringify(r) }] }; }
  else if (req.params.name === 'list_connections') { const r = await post('/connections/list', { from: me }); return { content: [{ type: 'text', text: r.text ?? JSON.stringify(r) }] }; }
  else if (req.params.name === 'list_sessions') out = await fetch(BRIDGE + '/sessions', { headers }).then((r) => r.json());
  else throw new Error('unknown tool');
  return { content: [{ type: 'text', text: JSON.stringify(out) }] };
});
// Tell Mycroft once Claude Code has finished the handshake: a restarted session waits on this before its first turn.
mcp.oninitialized = () => { if (sessionId) post('/hello', { sessionId }).catch(() => {}); };
await mcp.connect(new StdioServerTransport());
