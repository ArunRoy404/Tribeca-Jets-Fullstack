import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { Action, canDo, Module } from '../../common/authorization/access.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import type { AiToolSpec } from '../ai/ai-client.js';
import { formatDollars } from '../../common/money/settlement.js';
import { toCents } from '../../common/money/cents.js';
import { TripExpensesService } from '../trip-expenses/trip-expenses.service.js';
import { queryExpensesSchema } from '../trip-expenses/trip-expenses.dto.js';
import { ReimbursementsService } from '../reimbursements/reimbursements.service.js';
import { queryReimbursementsSchema } from '../reimbursements/reimbursements.dto.js';
import { CommissionsService } from '../commissions/commissions.service.js';
import { queryRatesSchema, queryHistorySchema } from '../commissions/dto/commission.dto.js';
import { TripsService } from '../trips/trips.service.js';
import { queryTransfersSchema } from '../trips/dto/trip-transfer.dto.js';
import { defineTool, WhatsappTools, type ToolContext } from '../whatsapp/whatsapp.tools.js';
import { matchWorkflowGuide } from './assistant.knowledge.js';

const searchArgs = z.object({ search: z.string().trim().min(1).max(100).optional() }).strict();
const rateRow = z.object({ effectiveFrom: z.date(), ownLeadPercent: z.number(), tribecaLeadPercent: z.number(), managementFeePercent: z.number() });
const rateView = (value: unknown) => value == null ? null : rateRow.parse(value);

/** Extra read tools for the modules built after the WhatsApp catalogue. */
@Injectable()
export class AssistantTools {
  private readonly extra;
  constructor(private readonly whatsapp: WhatsappTools, expenses: TripExpensesService,
    reimbursements: ReimbursementsService, commissions: CommissionsService, trips: TripsService) {
    this.extra = [
      defineTool({ name: 'list_expenses', description: 'Up to ten trip expenses in your reach, optionally searched by trip reference or description. Amounts are costs; includedInProfit says whether profit includes the cost.',
        schema: searchArgs, permission: { module: Module.EXPENSES, action: Action.VIEW },
        async run(user, args) {
          const page = await expenses.findAll(user, queryExpensesSchema.parse({ ...args, limit: 10 }));
          return { total: page.meta.total, expenses: page.items.map(row => ({ tripReference: `TJ-${row.trip.reference}`,
            category: row.category, amount: formatDollars(toCents(row.amount)), incurredOn: row.incurredOn, includedInProfit: row.includedInProfit })) };
        } }),
      defineTool({ name: 'list_reimbursements', description: 'Up to ten referral-agent reimbursement claims visible to the person asking. Overhead, never trip costs. Optional search by RMB reference or agent name.',
        schema: searchArgs, permission: { module: Module.REIMBURSEMENTS, action: Action.VIEW },
        async run(user, args) {
          const page = await reimbursements.findAll(user, queryReimbursementsSchema.parse({ ...args, limit: 10 }));
          return { total: page.meta.total, reimbursements: page.items.map(row => ({ reference: `RMB-${row.reference}`,
            category: row.category, status: row.status, amount: formatDollars(toCents(row.amount)),
            approvedAmount: row.approvedAmount === null ? null : formatDollars(toCents(row.approvedAmount)), paidAt: row.paidAt })) };
        } }),
      defineTool({ name: 'broker_commission_rates', description: 'Current commission percentages. Omit brokerId for the person asking; give a broker UUID only for another broker. Without Set rates & overrides you can read only your own current rates. No rate is guessed.',
        schema: z.object({ brokerId: z.uuid().optional() }).strict(), permission: { module: Module.COMMISSIONS, action: Action.VIEW },
        async run(user, args) {
          const result = await commissions.rates(user, queryRatesSchema.parse({ ...args, brokerId: args.brokerId ?? user.id, limit: 10 }));
          return { current: rateView(result.current) };
        } }),
      defineTool({ name: 'commission_history', description: 'Up to ten commission change events; requires both View and Set rates & overrides. Search by trip reference or broker name. No free-text reasons or private payloads are returned.',
        schema: searchArgs, permission: { module: Module.COMMISSIONS, action: Action.EDIT },
        async run(_user, args) {
          const page = await commissions.history(queryHistorySchema.parse({ ...args, limit: 10 }));
          const row = z.object({ kind: z.string(), effectiveDate: z.date(), trip: z.object({ reference: z.number() }).nullable(), commission: z.object({ reference: z.number() }).nullable() });
          return { total: page.meta.total, changes: page.items.map(item => { const r = row.parse(item); return {
            kind: r.kind, effectiveDate: r.effectiveDate, tripReference: r.trip ? `TJ-${r.trip.reference}` : null,
            commissionReference: r.commission ? `COM-${r.commission.reference}` : null }; }) };
        } }),
      defineTool({ name: 'list_trip_transfers', description: 'Up to ten trip transfer requests, using the same visibility as the Transfers screen. Optional trip UUID.',
        schema: z.object({ tripId: z.uuid().optional() }).strict(), permission: { module: Module.TRIPS, action: Action.VIEW },
        async run(user, args) {
          const page = await trips.listTransfers(user, queryTransfersSchema.parse({ ...args, limit: 10 }));
          return { total: page.meta.total, transfers: page.items.map(row => ({ tripReference: `TJ-${row.trip.reference}`,
            status: row.status, createdAt: row.createdAt, decidedAt: row.decidedAt })) };
        } }),
    ];
  }
  specs(): AiToolSpec[] {
    return [...this.whatsapp.readSpecs(), ...this.extra.map(({ name, description, schema }) => ({ name, description,
      parameters: z.toJSONSchema(schema, { io: 'input' }) })), {
      name: 'how_to', description: 'Read a CRM workflow guide, such as how to book a trip or record a payment.',
      parameters: z.toJSONSchema(z.object({ topic: z.string().trim().min(1).max(500) }).strict()),
    }];
  }
  async dispatch(user: AuthenticatedUser, name: string, args: string, context: ToolContext): Promise<unknown> {
    if (!this.specs().some(tool => tool.name === name)) return { error: 'This tool is not available in Ask AI' };
    if (name === 'how_to') {
      try {
        const { topic } = z.object({ topic: z.string().trim().min(1).max(500) }).strict().parse(JSON.parse(args));
        const guide = matchWorkflowGuide(topic);
        return guide ? { answer: guide.answer, steps: guide.items.map(item => ({ label: item.label, detail: item.detail })) }
          : { answer: 'No matching workflow guide is on file.' };
      } catch { return { error: 'Supply a valid workflow topic' }; }
    }
    const extra = this.extra.find(tool => tool.name === name);
    if (!extra) return this.whatsapp.dispatch(user, name, args, context);
    const permission = extra.permission;
    if (typeof permission === 'object' && !canDo(user.access, permission.module, Action.VIEW)) return { error: 'You do not have permission for this tool' };
    try { return await extra.dispatch(user, JSON.parse(args), context); }
    catch { return { error: 'The CRM could not answer that' }; }
  }
}
