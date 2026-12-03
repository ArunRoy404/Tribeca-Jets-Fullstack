import { Module, forwardRef } from '@nestjs/common';
import { TripsModule } from '../trips/trips.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { TripExpensesService } from './trip-expenses.service.js';
import { TripExpensesController } from './trip-expenses.controller.js';
@Module({
  imports:[forwardRef(() => TripsModule),UploadsModule],
  controllers:[TripExpensesController],providers:[TripExpensesService],exports:[TripExpensesService],
})
export class TripExpensesModule {}

