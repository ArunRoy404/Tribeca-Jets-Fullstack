import { Injectable } from '@nestjs/common';
import { phoneDigits } from '../../common/phone/phone.js';
import { RedisService } from '../../core/redis/redis.service.js';
import { AiMemory, type MemoryMessage } from '../ai/ai.memory.js';
export type { MemoryMessage } from '../ai/ai.memory.js';
@Injectable()
export class WhatsappMemory {
  private readonly memory: AiMemory;
  constructor(redis: RedisService) { this.memory = new AiMemory(redis); }
  load(phone: string) { return this.memory.load('whatsapp', phoneDigits(phone)); }
  save(phone: string, history: MemoryMessage[], text: string, reply: string) {
    return this.memory.save('whatsapp', phoneDigits(phone), history, text, reply);
  }
  reset(phone: string) { return this.memory.reset('whatsapp', phoneDigits(phone)); }
}
