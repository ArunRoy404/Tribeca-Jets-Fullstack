import type { AiClient, AiMessage, AiToolSpec } from './ai-client.js';
export type LoopResult =
  | { kind: 'text'; text: string; tools: string[] }
  | { kind: 'proposal'; proposal: unknown; tools: string[] }
  | { kind: 'too_many_steps'; tools: string[] }
  | { kind: 'unavailable'; tools: string[] };
/** Tool results live only for this question. The caller dispatcher refuses unavailable tools. */
export async function runAgentLoop(input: {
  client: AiClient; instructions: string | (() => string); history: AiMessage[]; text: string;
  tools: AiToolSpec[]; dispatch: (name: string, args: string) => Promise<unknown>;
  onProposal?: (result: unknown) => boolean; onUnavailable?: (error: unknown) => void; maxRounds?: number;
}): Promise<LoopResult> {
  const messages: AiMessage[] = [...input.history, { kind: 'text', role: 'user', text: input.text }];
  const known = new Set(input.tools.map(t => t.name));
  const tools = new Set<string>();
  const maxRounds = input.maxRounds ?? 5;
  for (let round = 0; round < maxRounds; round++) {
    let turn;
    try {
      turn = await input.client.respond({ instructions: typeof input.instructions === 'function' ? input.instructions() : input.instructions,
        messages: [...messages], tools: input.tools });
    } catch (error) { input.onUnavailable?.(error); return { kind: 'unavailable', tools: [...tools] }; }
    if (turn.kind === 'text') return { ...turn, tools: [...tools] };
    if (round === maxRounds - 1) break;
    for (const call of turn.calls) messages.push({ kind: 'tool_call', ...call });
    for (const call of turn.calls) {
      // WhatsApp historically dispatches unknown tools to its own refusal too.
      if (known.has(call.name)) tools.add(call.name);
      const result = await input.dispatch(call.name, call.argumentsJson);
      if (input.onProposal?.(result)) return { kind: 'proposal', proposal: result, tools: [...tools] };
      messages.push({ kind: 'tool_result', id: call.id, resultJson: JSON.stringify(result) });
    }
  }
  return { kind: 'too_many_steps', tools: [...tools] };
}
