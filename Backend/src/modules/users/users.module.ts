import { AuthModule } from '../auth/auth.module.js';
import { Module } from '@nestjs/common';
import { RolesController } from './roles.controller.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { TripsModule } from '../trips/trips.module.js';

/**
 * Prisma, Audit and Mail are @Global, so only this module's own providers are
 * listed. UsersService is exported because other modules resolve staff through
 * it rather than querying the users table directly.
 */
@Module({
  imports: [TripsModule, AuthModule],
  controllers: [UsersController, RolesController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
