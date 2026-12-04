import { Module } from '@nestjs/common';
import { WhatsappModule } from '../whatsapp/whatsapp.module.js';
import { TripExpensesModule } from '../trip-expenses/trip-expenses.module.js';
import { ReimbursementsModule } from '../reimbursements/reimbursements.module.js';
import { CommissionsModule } from '../commissions/commissions.module.js';
import { AssistantTools } from './assistant.tools.js';
import { TripsModule } from '../trips/trips.module.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantService } from './assistant.service.js';

@Module({
  imports: [WhatsappModule, TripsModule, TripExpensesModule, ReimbursementsModule, CommissionsModule],
  controllers: [AssistantController],
  providers: [AssistantService, AssistantTools],
})
export class AssistantModule {}
