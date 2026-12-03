import { Module } from '@nestjs/common';
import { FetService } from './fet.service.js';
import { FetController } from './fet.controller.js';
@Module({
  controllers: [FetController],
  providers: [FetService],
  exports: [FetService],
})
export class FetModule {}
