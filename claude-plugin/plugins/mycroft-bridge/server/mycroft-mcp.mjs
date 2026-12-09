// Spike: Mycroft MCP server attached to each Claude Code session. Tools out, channel events in.
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
const BRIDGE = process.env.MYCROFT_BRIDGE ?? 'http://127.0.0.1:4577';
const sessionId = process.env.CLAUDE_CODE_SESSION_ID ?? null;
const post = (path, body) => fetch(BRIDGE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

const mcp = new Server({ name: 'mycroft', version: '0.0.1' }, {
  capabilities: { tools: {} },
  instructions: 'Mycroft bus. Messages from the orchestrator and other sessions arrive wrapped in <mycroft-message from="...">. Reply to a sender with send_message. Use report_result when you finish a task Mycroft gave you.',
});
const tools = [
  { name: 'send_message', description: 'Send a message to another session (by name) or to the orchestrator ("mycroft").', inputSchema: { type: 'object', properties: { to: { type: 'string' }, text: { type: 'string' } }, required: ['to', 'text'] } },
  { name: 'report_result', description: 'Report the result of a task to Mycroft.', inputSchema: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'] } },
  { name: 'list_sessions', description: 'List sessions known to Mycroft.', inputSchema: { type: 'object', properties: {} } },
];
const me = sessionId;
mcp.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
mcp.setRequestHandler(CallToolRequestSchema, async (req) => {
  const a = req.params.arguments ?? {};
  let out;
  if (req.params.name === 'send_message') out = a.to === 'mycroft' ? await post('/report', { kind: 'message', from: me, text: a.text }) : await post('/send', { to: a.to, from: me, text: a.text });
  else if (req.params.name === 'report_result') out = await post('/report', { kind: 'result', from: me, summary: a.summary });
  else if (req.params.name === 'list_sessions') out = await fetch(BRIDGE + '/sessions').then((r) => r.json());
  else throw new Error('unknown tool');
  return { content: [{ type: 'text', text: JSON.stringify(out) }] };
});
await mcp.connect(new StdioServerTransport());
await post('/mcp/hello', { sessionId }).catch(() => ({}));
