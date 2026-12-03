import { Injectable, Logger } from '@nestjs/common';

export interface MailOutcomeHandler {
  onFailed(emailMessageId: string): Promise<void>;
  onSent?(emailMessageId: string): Promise<void>;
}

/** Infrastructure only: business modules register themselves without an import cycle. */
@Injectable()
export class MailOutcomes {
  private readonly handlers = new Set<MailOutcomeHandler>();
  private readonly logger = new Logger(MailOutcomes.name);

  register(handler: MailOutcomeHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  async sent(id: string): Promise<void> {
    for (const handler of this.handlers) {
      try {
        await handler.onSent?.(id);
      } catch (error) {
        this.logger.error('Email sent handler failed', error);
      }
    }
  }

  async failed(id: string): Promise<void> {
    for (const handler of this.handlers) {
      try {
        await handler.onFailed(id);
      } catch (error) {
        this.logger.error('Email failure recovery failed', error);
      }
    }
  }
}
