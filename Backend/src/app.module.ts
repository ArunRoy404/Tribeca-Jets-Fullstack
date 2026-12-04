import { ReimbursementsModule } from './modules/reimbursements/reimbursements.module.js';
import { TripExpensesModule } from './modules/trip-expenses/trip-expenses.module.js';
import { FetModule } from './modules/fet/fet.module.js';
import { RemindersModule } from './modules/reminders/reminders.module.js';
import { DiscoveryModule } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { PasswordChangeGuard } from './common/guards/password-change.guard.js';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';

import { AppConfigModule } from './config/config.module.js';
import { PrismaModule } from './core/prisma/prisma.module.js';
import { RedisModule } from './core/redis/redis.module.js';
import { StorageModule } from './core/storage/storage.module.js';
import { AuditModule } from './core/audit/audit.module.js';
import { MailModule } from './core/mail/mail.module.js';

import { AuthModule } from './modules/auth/auth.module.js';
import { ClientsModule } from './modules/clients/clients.module.js';
import { AirportsModule } from './modules/airports/airports.module.js';
import { OperatorsModule } from './modules/operators/operators.module.js';
import { AircraftModule } from './modules/aircraft/aircraft.module.js';
import { UploadsModule } from './modules/uploads/uploads.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { TripRequestsModule } from './modules/trip-requests/trip-requests.module.js';
import { OperatorQuotesModule } from './modules/operator-quotes/operator-quotes.module.js';
import { QuotesModule } from './modules/quotes/quotes.module.js';
import { NotesModule } from './modules/notes/notes.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ClientCreditsModule } from './modules/client-credits/client-credits.module.js';
import { CharterRatesModule } from './modules/charter-rates/charter-rates.module.js';
import { TripsModule } from './modules/trips/trips.module.js';
import { TripOpenItemsModule } from './modules/trips/trip-open-items.module.js';
import { ItinerariesModule } from './modules/itineraries/itineraries.module.js';
import { ScheduleModule } from './modules/schedule/schedule.module.js';
import { FlightTrackingModule } from './modules/flight-tracking/flight-tracking.module.js';
import { TasksModule } from './modules/tasks/tasks.module.js';
import { EmailTemplatesModule } from './modules/email-templates/email-templates.module.js';
import { EmptyLegsModule } from './modules/empty-legs/empty-legs.module.js';
import { CommissionsModule } from './modules/commissions/commissions.module.js';
import { ReferralsModule } from './modules/referrals/referrals.module.js';
import { ReceivablesModule } from './modules/receivables/receivables.module.js';
import { OperatorPaymentsModule } from './modules/operator-payments/operator-payments.module.js';
import { TransactionsModule } from './modules/transactions/transactions.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { ClientPortalModule } from './modules/client-portal/client-portal.module.js';
import { AssistantModule } from './modules/assistant/assistant.module.js';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { UsersModule } from './modules/users/users.module.js';

import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { CsrfGuard } from './common/guards/csrf.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { AccessGuard } from './common/guards/access.guard.js';
import { RateLimitGuard } from './common/guards/rate-limit.guard.js';
import { ZodValidationPipe } from './common/pipes/zod-validation.pipe.js';
import { TransformInterceptor } from './common/interceptors/transform.interceptor.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

@Module({
  imports: [ReimbursementsModule, TripExpensesModule, FetModule,
    // Lets the OpenAPI document read the same @Public/@RequireAccess
    // metadata the guards read, so the documented 401s and 403s cannot drift
    // from what is actually enforced. See common/openapi/describe-responses.ts.
    DiscoveryModule,
    // Config first: every other module reads validated env from it.
    AppConfigModule,

    // Infrastructure (all @Global).
    PrismaModule,
    RedisModule,
    StorageModule,
    AuditModule,
    MailModule,

    // Feature modules — one per domain, added as each is built.
    HealthModule,
    AuthModule,
    UsersModule,
    ClientsModule,
    AirportsModule,
    OperatorsModule,
    AircraftModule,
    UploadsModule,
    SettingsModule,
    TripRequestsModule,
    OperatorQuotesModule,
    QuotesModule,
    NotesModule,
    NotificationsModule,
    RemindersModule,
    ClientCreditsModule,
    CharterRatesModule,
    TripsModule,
    TripOpenItemsModule,
    ItinerariesModule,
    ScheduleModule,
    FlightTrackingModule,
    TasksModule,
    EmailTemplatesModule,
    EmptyLegsModule,
    CommissionsModule,
    ReferralsModule,
    ReceivablesModule,
    OperatorPaymentsModule,
    TransactionsModule,
    DashboardModule,
    ReportsModule,
    DocumentsModule,
    ClientPortalModule,
    AssistantModule,
    WhatsappModule,
  ],
  providers: [
    /**
     * Guard order matters and is the security posture of the whole API:
     *   1. JwtAuthGuard   — authenticated by default; opt out with @Public()
     *   2. CsrfGuard      — cookie sessions need CSRF protection on writes
     *   3. RolesGuard        — coarse role checks from @Roles()
     *   4. AccessGuard       — per-person module/action, @RequireAccess(),
     *                          and @StaffOnly() by stored role
     *   5. RateLimitGuard    — per-route limits from @RateLimit()
     *
     * None of them does row-level filtering; that belongs in the service
     * layer, which reads the role's reach (reachOf) and narrows its own
     * `where` clause. The old role matrix (PermissionsGuard,
     * @RequirePermissions) was deleted on 10 Nov 2026.
     */
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PasswordChangeGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },

    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
