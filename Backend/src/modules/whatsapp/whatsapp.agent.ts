import { Inject, Injectable, Logger } from '@nestjs/common';
import { formatMomentIn } from '../../common/dates/time-zone.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { SettingsService } from '../settings/settings.service.js';
import { WhatsappActions } from './whatsapp.actions.js';
import { AI_CLIENT, type AiClientSource } from '../ai/ai-client.js';
import { runAgentLoop } from '../ai/ai.loop.js';
import { COMMON_AI_INSTRUCTIONS } from '../ai/ai.instructions.js';
import type { WhatsappDocument } from './whatsapp.document.js';
import { WhatsappEvent, type ProposalDetails } from './whatsapp-history.events.js';
import { WhatsappMemory, type MemoryMessage } from './whatsapp.memory.js';
import { proposalDetails, WhatsappPending } from './whatsapp.pending.js';
import { isProposal, WhatsappTools, type ToolContext } from './whatsapp.tools.js';

export const AI_UNAVAILABLE_REPLY = "I couldn't reach the AI service just now — please try again in a minute.";
export const NARROW_QUESTION_REPLY = 'Please narrow it down — that question needs more steps than I can take in one reply.';
export const NOTHING_PENDING_REPLY = 'Nothing is waiting for confirmation — it may have expired after 5 minutes.';
const CONFIRM_PROMPT = 'Reply *CONFIRM* to proceed or *CANCEL* to abort (expires in 5 minutes).';

export interface WhatsappReply {
  text: string;
  documents: WhatsappDocument[];
  answer?: { tools: string[] } | { proposal: ProposalDetails };
}

export type ActionEvent =
  | { action: typeof WhatsappEvent.ACTION_CANCELLED; details: ProposalDetails }
  | { action: typeof WhatsappEvent.ACTION_CONFIRMED; details: ProposalDetails & { outcome: 'done' | 'refused' } };

type RecordActionEvent = (event: ActionEvent) => Promise<void>;

const normaliseCommand = (text: string) => text.trim().replace(/[.!]$/, '').toUpperCase();
export function isConfirmationCommand(text: string): boolean {
  return ['CONFIRM', 'CANCEL'].includes(normaliseCommand(text));
}

export const WHATSAPP_INSTRUCTIONS = `You are the Tribeca Jets Command Center assistant, speaking to the company's Super Admin on WhatsApp.
${COMMON_AI_INSTRUCTIONS}
Use WhatsApp formatting: *bold*, _italic_, and - bullets. No Markdown headings, tables or links syntax. Keep answers short for a phone.
Propose CRM actions with the proposal tools when available. They run only when the Super Admin replies CONFIRM, and you must never say a proposed action is done.
Use list_pending_approvals and list_open_tasks to find records to act on. Work out dates like "Friday" from the Now line.
When a day could mean two dates ("next Friday" when Friday is in the next few days, "this weekend" on a Friday), ask which date before proposing.
Ask for missing details instead of guessing, including the other name when given only one name for a lead, or a payment's amount or method.
Use the current date, time and zone above for today, tomorrow, tonight, this week and weekday names. If asked which zone you use, name that zone.
When the Super Admin says where they are or asks for another zone ("I'm in London", "use Dubai time"), call set_my_timezone first, then answer from its result. Never answer in any other zone without changing it.
When an answer depends on a relative day, name the date and zone once, as in "Tomorrow, Fri 20 Nov (Asia/Dhaka)".
Write every time on a 24-hour clock, like 14:30. Never use AM or PM. Flight departure and arrival times are local at their respective airports. Say "10:00 local" and keep the stored time without converting it to the Super Admin's zone.
When confirming a time zone change, name the resulting zone and local time from the tool.`;

/** A bounded conversation. Only the final text survives this loop. */
@Injectable()
export class WhatsappAgent {
  private readonly logger = new Logger(WhatsappAgent.name);

  constructor(
    @Inject(AI_CLIENT) private readonly getClient: AiClientSource,
    private readonly memory: WhatsappMemory,
    private readonly tools: WhatsappTools,
    private readonly settings: SettingsService,
    private readonly pending: WhatsappPending,
    private readonly actions: WhatsappActions,
  ) {}

  async ready(): Promise<boolean> { return (await this.getClient()) !== null; }

  private async takeCancelled(phone: string, recordAction?: RecordActionEvent) {
    const action = await this.pending.take(phone);
    const details = action && proposalDetails(action);
    if (details) await recordAction?.({ action: WhatsappEvent.ACTION_CANCELLED, details });
    return action;
  }

  async cancelPending(phone: string, recordAction?: RecordActionEvent): Promise<string> {
    const action = await this.takeCancelled(phone, recordAction);
    return action ? `(Not done: ${action.summary} — cancelled.)\n\n` : '';
  }

  private async rememberAction(phone: string, text: string, reply: string, history?: MemoryMessage[]): Promise<void> {
    // Losing history must not hide a proposal or an action that already ran.
    try {
      await this.memory.save(phone, history ?? await this.memory.load(phone), text, reply);
    } catch (error: unknown) {
      this.logger.error(`WhatsApp action memory failed (${error instanceof Error ? error.constructor.name : 'UnknownError'})`);
    }
  }

  /** Only a message that passed the webhook gates can propose or confirm. */
  async reply(user: AuthenticatedUser, phone: string, text: string, allowActions = false, recordAction?: RecordActionEvent): Promise<WhatsappReply> {
    if (allowActions) {
      const command = normaliseCommand(text);
      if (command === 'CONFIRM') {
        const action = await this.pending.take(phone);
        const result = action && await this.actions.run(user, action);
        const details = action && proposalDetails(action);
        if (details && result) {
          await recordAction?.({ action: WhatsappEvent.ACTION_CONFIRMED, details: { ...details, outcome: result.outcome, ref: result.ref } });
        }
        const reply = result?.text ?? NOTHING_PENDING_REPLY;
        await this.rememberAction(phone, text, reply);
        return { text: reply, documents: [] };
      }
      if (command === 'CANCEL') {
        const reply = await this.takeCancelled(phone, recordAction) ? 'Cancelled — nothing was changed.' : NOTHING_PENDING_REPLY;
        return { text: reply, documents: [] };
      }
    }
    const prefix = allowActions ? await this.cancelPending(phone, recordAction) : '';
    if (['reset', 'new'].includes(text.trim().toLowerCase())) {
      await this.memory.reset(phone);
      return { text: prefix + 'Conversation cleared. Ready for a new question.', documents: [] };
    }
    const client = await this.getClient();
    if (!client) return { text: prefix + AI_UNAVAILABLE_REPLY, documents: [] };

    const history = await this.memory.load(phone);
    let companyTimeZone: Promise<string> | undefined;
    const readCompanyTimeZone = () =>
      companyTimeZone ??= this.settings.read().then((settings) => settings.companyTimeZone);
    const context: ToolContext = {
      timeZone: user.timeZone ?? await readCompanyTimeZone(),
      companyTimeZone: readCompanyTimeZone,
      documents: [],
      ...(allowActions ? { phone, replyPrefix: prefix } : {}),
    };
    const now = new Date();
    const specs = this.tools.specs(allowActions);
    const result = await runAgentLoop({
      client, history, text, tools: specs,
      instructions: () => `Now: ${formatMomentIn(now, context.timeZone)} in ${context.timeZone} — the Super Admin's time zone.\n${WHATSAPP_INSTRUCTIONS}`,
      dispatch: (name, args) => this.tools.dispatch(user, name, args, context),
      onProposal: isProposal,
      onUnavailable: error => this.logger.error(`WhatsApp AI failed (${error instanceof Error ? error.name : 'UnknownError'})`),
    });
    if (result.kind === 'text') {
      const reply = (prefix + result.text).slice(0, 3500);
      await this.memory.save(phone, history, text, reply);
      return { text: reply, documents: context.documents, ...(recordAction && { answer: { tools: result.tools } }) };
    }
    if (result.kind === 'proposal' && isProposal(result.proposal)) {
      const reply = `${prefix}⚠️ ${result.proposal.summary}\n\n${CONFIRM_PROMPT}`;
      await this.rememberAction(phone, text, reply, history);
      const proposal = context.proposal && proposalDetails(context.proposal);
      return { text: reply, documents: [], ...(proposal && recordAction && { answer: { proposal } }) };
    }
    return { text: prefix + (result.kind === 'too_many_steps' ? NARROW_QUESTION_REPLY : AI_UNAVAILABLE_REPLY), documents: [] };
  }
}
