import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ReimbursementsService } from './reimbursements.service.js';
import { ReimbursementsController } from './reimbursements.controller.js';
@Module({imports:[UploadsModule,NotificationsModule,SettingsModule],controllers:[ReimbursementsController],providers:[ReimbursementsService],exports:[ReimbursementsService]})
export class ReimbursementsModule {}
