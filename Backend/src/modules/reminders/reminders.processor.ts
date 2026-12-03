import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, type OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { RemindersService } from './reminders.service.js';

export const REMINDERS_QUEUE = 'reminders';
export const REMINDERS_SCHEDULER = 'company-reminders';

@Processor(REMINDERS_QUEUE, { concurrency: 1 })
export class RemindersProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(RemindersProcessor.name);
  constructor(
    @InjectQueue(REMINDERS_QUEUE) private readonly queue: Queue,
    private readonly reminders: RemindersService,
  ) {
    super();
  }

  async onModuleInit() {
    try {
      // Queue-wide, across API instances, as well as one job per worker.
      await this.queue.setGlobalConcurrency(1);
      await this.queue.upsertJobScheduler(
        REMINDERS_SCHEDULER,
        { every: 300_000 },
        {
          name: 'run',
          data: {},
          opts: { removeOnComplete: 100, removeOnFail: 100 },
        },
      );
    } catch {
      this.logger.warn('Reminder kind=SCHEDULER failed count=1');
    }
  }

  async process(): Promise<void> {
    try {
      await this.reminders.run(new Date());
    } catch {
      this.logger.warn('Reminder kind=RUN failed count=1');
    }
  }
}
