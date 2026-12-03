import { FetModule } from '../fet/fet.module.js';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ClientsModule } from '../clients/clients.module.js';
import { ReceivablesModule } from '../receivables/receivables.module.js';
import { OperatorPaymentsModule } from '../operator-payments/operator-payments.module.js';
import { QuotesModule } from '../quotes/quotes.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RemindersService } from './reminders.service.js';
import { REMINDERS_QUEUE, RemindersProcessor } from './reminders.processor.js';

@Module({
  imports: [FetModule,
    BullModule.registerQueue({ name: REMINDERS_QUEUE }),
    ClientsModule,
    ReceivablesModule,
    OperatorPaymentsModule,
    QuotesModule,
    NotificationsModule,
  ],
  providers: [RemindersService, RemindersProcessor],
})
export class RemindersModule {}
