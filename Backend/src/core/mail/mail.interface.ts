export interface MailAttachment {
  filename: string;
  contentType: string;
  /** Base64-encoded binary payload so attachments serialise cleanly through the BullMQ Redis queue. */
  contentBase64: string;
}

export interface MailMessage {
  to: string;
  cc?: string[];
  subject: string;
  /** Plain-text body. Always populated — some clients never render HTML. */
  text: string;
  html?: string;
  /**
   * Where replies go. An email a broker sends to a client from the CRM leaves
   * from the desk's address, and the client's answer must reach the broker.
   */
  replyTo?: string;
  attachments?: MailAttachment[];
}

/**
 * Contract every mail backend implements.
 *
 * Mirrors the storage driver pattern: which backend is active is decided once
 * at boot from env, and feature code never branches on it.
 */
export interface MailDriver {
  readonly name: 'smtp' | 'log';
  send(message: MailMessage): Promise<void>;
}

export const MAIL_DRIVER = Symbol('MAIL_DRIVER');
