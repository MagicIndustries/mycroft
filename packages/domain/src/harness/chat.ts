// The one model API the native harness speaks: OpenAI-style chat completions
// with tool calls. MLX's server, llama.cpp, Ollama, LM Studio and most hosted
// APIs all serve it, so a new model is a catalogue row, not new code.

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

export interface ToolSpec {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface Completion {
  message: Extract<ChatMessage, { role: 'assistant' }>;
  finishReason: string | null;
  usage: { promptTokens: number | null; completionTokens: number | null };
  durationMs: number;
}

// PLACEHOLDER, not measured: how long one model call may take before it is
// abandoned. Local models on a busy machine can be slow; replace this from the
// harness.completion durations in the event log.
const COMPLETION_TIMEOUT_MS = 300_000;

const num = (value: unknown) => (typeof value === 'number' ? value : null);

export async function complete(input: {
  endpoint: string;
  model: string;
  messages: ChatMessage[];
  tools: ToolSpec[];
}): Promise<Completion> {
  const started = Date.now();
  const response = await fetch(`${input.endpoint.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: input.model, messages: input.messages, tools: input.tools }),
    signal: AbortSignal.timeout(COMPLETION_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(
      `The model answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
    );
  const body = (await response.json()) as {
    choices?: {
      finish_reason?: string | null;
      message?: { content?: string | null; tool_calls?: ToolCall[] };
    }[];
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
  };
  const choice = body.choices?.[0];
  if (!choice?.message) throw new Error('The model sent back no message.');
  const calls = choice.message.tool_calls ?? [];
  return {
    message: {
      role: 'assistant',
      content: choice.message.content ?? null,
      ...(calls.length > 0 ? { tool_calls: calls } : {}),
    },
    finishReason: choice.finish_reason ?? null,
    usage: {
      promptTokens: num(body.usage?.prompt_tokens),
      completionTokens: num(body.usage?.completion_tokens),
    },
    durationMs: Date.now() - started,
  };
}
