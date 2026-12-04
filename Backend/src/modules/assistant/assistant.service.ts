import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { formatMomentIn } from '../../common/dates/time-zone.js';
import { AuditService } from '../../core/audit/audit.service.js';
import { AI_CLIENT, type AiClientSource } from '../ai/ai-client.js';
import { AiMemory } from '../ai/ai.memory.js';
import { runAgentLoop } from '../ai/ai.loop.js';
import { ASK_AI_INSTRUCTIONS } from '../ai/ai.instructions.js';
import { SettingsService } from '../settings/settings.service.js';
import { WhatsappSettingsService } from '../whatsapp/whatsapp-settings.service.js';
import { AI_UNAVAILABLE_REPLY, NARROW_QUESTION_REPLY } from '../whatsapp/whatsapp.agent.js';
import { suggestionsForContext } from './assistant.knowledge.js';
import { AssistantTools } from './assistant.tools.js';
import type { AskAssistantInput } from './dto/assistant.dto.js';
import { MODULES } from '../../common/authorization/access.catalogue.js';
// Page context is a known label, never caller-supplied instructions or record ids.
const pageLabels = new Map(MODULES.flatMap(({ module, label }) =>
  [[label.toLowerCase(), label], [module.replaceAll('_', ' ').toLowerCase(), label]]));
for (const label of ['Account', 'Notifications', 'Invoices']) pageLabels.set(label.toLowerCase(), label);
@Injectable()
export class AssistantService {
  constructor(private readonly settings: WhatsappSettingsService,
    @Inject(AI_CLIENT) private readonly getClient: AiClientSource,
    private readonly memory: AiMemory, private readonly tools: AssistantTools,
    private readonly company: SettingsService, private readonly audit: AuditService) {}
  suggestions(context?: string) { return { context: context || 'Dashboard', suggestions: suggestionsForContext(context) }; }
  async status() { return { enabled: await this.settings.askAiEnabled() && (await this.settings.ai()) !== null }; }
  async reset(user: AuthenticatedUser) {
    await this.memory.reset('ask-ai', user.id);
    await this.audit.record({ actorId: user.id, action: 'assistant.reset', entityType: 'User', entityId: user.id });
    return { answer: 'Conversation cleared. Ready for a new question.', tools: [] as string[] };
  }
  async ask(user: AuthenticatedUser, { question, context }: AskAssistantInput) {
    if (!(await this.status()).enabled) throw new ConflictException('Ask AI is switched off.');
    if (['reset', 'new'].includes(question.trim().toLowerCase())) return this.reset(user);
    const client = await this.getClient();
    const timeZone = user.timeZone ?? (await this.company.read()).companyTimeZone;
    const history = await this.memory.load('ask-ai', user.id);
    const page = pageLabels.get(context?.trim().toLowerCase() ?? '');
    const result = client ? await runAgentLoop({ client, history, text: question, tools: this.tools.specs(),
      instructions: `Now: ${formatMomentIn(new Date(), timeZone)} in ${timeZone}.\n${ASK_AI_INSTRUCTIONS}\nThe person is on: ${page || 'Dashboard'}`,
      dispatch: (name, args) => this.tools.dispatch(user, name, args, { timeZone,
        companyTimeZone: async () => (await this.company.read()).companyTimeZone, documents: [] }),
    }) : { kind: 'unavailable' as const, tools: [] as string[] };
    const answer = result.kind === 'text' ? result.text : result.kind === 'too_many_steps' ? NARROW_QUESTION_REPLY : AI_UNAVAILABLE_REPLY;
    if (result.kind === 'text') await this.memory.save('ask-ai', user.id, history, question, answer);
    await this.audit.record({ actorId: user.id, action: 'assistant.asked', entityType: 'User', entityId: user.id,
      metadata: { tools: result.tools, outcome: result.kind === 'text' ? 'answered' : result.kind === 'too_many_steps' ? result.kind : 'unavailable' } });
    return { answer, tools: result.tools };
  }
}
