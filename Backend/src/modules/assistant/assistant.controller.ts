import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { StaffOnly } from '../../common/decorators/access.decorator.js';
import { AccessGuard } from '../../common/guards/access.guard.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';
import { AssistantService } from './assistant.service.js';
import { AskAssistantDto, AssistantSuggestionsQueryDto } from './dto/assistant.dto.js';

@ApiTags('Assistant')
@StaffOnly()
@UseGuards(AccessGuard)
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get('suggestions')
  @ApiOperation({
    summary: 'Context-aware starter prompts for the Command Center Assistant',
  })
  suggestions(@Query() query: AssistantSuggestionsQueryDto) {
    return this.assistant.suggestions(query.context);
  }

  @Get('status')
  status() { return this.assistant.status(); }

  @Post('reset')
  @HttpCode(HttpStatus.OK)
  reset(@CurrentUser() user: AuthenticatedUser) { return this.assistant.reset(user); }

  @Post('ask')
  @RateLimit({ limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ask the Command Center Assistant a live data or workflow question',
    description: 'Read-only answers using the caller permissions and reach; returns answer text and tool names only.',
  })
  ask(@CurrentUser() user: AuthenticatedUser, @Body() body: AskAssistantDto) {
    return this.assistant.ask(user, body);
  }
}
