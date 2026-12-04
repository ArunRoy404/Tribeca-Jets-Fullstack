import { Module } from '@nestjs/common';
import { ReimbursementsModule } from '../reimbursements/reimbursements.module.js';
import { ReceivablesModule } from '../receivables/receivables.module.js';
import { OperatorPaymentsModule } from '../operator-payments/operator-payments.module.js';
import { CommissionsModule } from '../commissions/commissions.module.js';
import { TransactionsController } from './transactions.controller.js';
import { TransactionsService } from './transactions.service.js';

/**
 * A view over the three money modules, reading each through its own service.
 * Exported for the WhatsApp ledger read.
 */
@Module({
  imports: [ReimbursementsModule, ReceivablesModule, OperatorPaymentsModule, CommissionsModule],
  controllers: [TransactionsController],
  providers: [TransactionsService],
  exports: [TransactionsService],
})
export class TransactionsModule {}
