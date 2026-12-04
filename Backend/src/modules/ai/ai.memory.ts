import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { RedisService } from '../../core/redis/redis.service.js';

const MEMORY_TTL_SECONDS = 30 * 60;
const MAX_MESSAGES = 12;
const textMessage = z.object({ kind: z.literal('text'), role: z.enum(['user', 'assistant']), text: z.string() });
export type MemoryMessage = z.infer<typeof textMessage>;

/**
 * Six exchanges, expiring half an hour after the last answer. Tool arguments
 * and rows never enter this store: a later question must read current CRM data.
 */
@Injectable()
export class AiMemory {
  constructor(private readonly redis: RedisService) {}

  private key(namespace: string, key: string): string {
    return `${namespace}:memory:${key}`;
  }

  async load(namespace: string, key: string): Promise<MemoryMessage[]> {
    const stored = await this.redis.getString(this.key(namespace, key));
    return stored ? z.array(textMessage).parse(JSON.parse(stored)).slice(-MAX_MESSAGES) : [];
  }

  async save(namespace: string, key: string, history: MemoryMessage[], text: string, reply: string): Promise<void> {
    // Construct the fields again rather than trusting a caller's object: only
    // user text and final replies may survive this question.
    const messages: MemoryMessage[] = [
      ...history.map((message) => ({ kind: 'text' as const, role: message.role, text: message.text })),
      { kind: 'text', role: 'user', text },
      { kind: 'text', role: 'assistant', text: reply },
    ];
    await this.redis.setString(this.key(namespace, key), JSON.stringify(messages.slice(-MAX_MESSAGES)), MEMORY_TTL_SECONDS);
  }

  async reset(namespace: string, key: string): Promise<void> {
    await this.redis.del(this.key(namespace, key));
  }
}
