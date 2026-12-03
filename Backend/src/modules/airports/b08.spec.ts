import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { resolveAccess } from '../../common/authorization/access.js';
import {
  UserRole,
  LeadSource,
  TripType,
  DocumentCategory,
} from '../../generated/prisma/enums.js';
import { ClientsService } from '../clients/clients.service.js';
import { TripsService } from '../trips/trips.service.js';
import { ItinerariesService } from '../itineraries/itineraries.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { isSensitive } from '../documents/documents.rules.js';
import { AirportsService } from './airports.service.js';
import { AirportFbosService } from './airport-fbos.service.js';
import { estimateTrip } from '../charter-rates/charter-rates.estimate.js';
import { estimateSchema } from '../charter-rates/dto/charter-rate.dto.js';
import type { AuthenticatedUser } from '../../common/types/api.types.js';

const owner: AuthenticatedUser = {
  id: 'owner',
  email: 'owner@example.com',
  role: UserRole.SUPER_ADMIN,
  access: resolveAccess(UserRole.SUPER_ADMIN, null),
};
const uuid = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';

describe('B8 referrer writes', () => {
  function setup(current = {}) {
    const prisma = {
      client: {
        findFirst: vi
          .fn()
          .mockResolvedValue({
            id: uuid,
            leadSource: LeadSource.REFERRAL,
            referredByUserId: null,
            referredByName: null,
            ...current,
          }),
        update: vi.fn(),
      },
      user: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    const service = new ClientsService(
      prisma as never,
      { record: vi.fn() } as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { service, prisma };
  }
  it('refuses both fields with a named 400', async () => {
    const { service } = setup();
    await expect(
      service.update(owner, uuid, {
        referredByUserId: uuid,
        referredByName: 'Alex',
      }),
    ).rejects.toMatchObject({
      response: {
        errors: { referredByName: 'Choose a person or type a name, not both' },
      },
    });
  });
  it('clears both when the source changes', async () => {
    const { service, prisma } = setup({ referredByUserId: uuid });
    await service.update(owner, uuid, { leadSource: LeadSource.DIRECT });
    expect(prisma.client.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          referredByUserId: null,
          referredByName: null,
        }),
      }),
    );
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });
  it('refuses a missing, archived or wrong-role referrer', async () => {
    const { service, prisma } = setup();
    await expect(
      service.update(owner, uuid, { referredByUserId: uuid }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          role: {
            in: expect.arrayContaining([
              UserRole.BROKER,
              UserRole.REFERRAL_AGENT,
            ]),
          },
        }),
      }),
    );
  });
  it('does not revalidate an unchanged user', async () => {
    const { service, prisma } = setup({ referredByUserId: uuid });
    await service.update(owner, uuid, { referredByUserId: uuid });
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });
  it('Contract is not sensitive', () =>
    expect(isSensitive(DocumentCategory.CONTRACT)).toBe(false));
});

describe('B8 minimum hours', () => {
  const rate = { hourlyRate: 1000, averageSpeedKnots: 100, minimumHours: 3 };
  it.each([1, 2])('each mode for %i legs', (legs) => {
    expect(estimateTrip(100, rate, legs)?.totalBilledHours).toBe(legs);
    expect(
      estimateTrip(100, rate, legs, { mode: 'NONE', hours: 10 })
        ?.totalBilledHours,
    ).toBe(legs);
    expect(
      estimateTrip(100, rate, legs, { mode: 'PER_LEG' })?.totalBilledHours,
    ).toBe(3 * legs);
    expect(
      estimateTrip(100, rate, legs, { mode: 'PER_TRIP', hours: 4 })
        ?.totalBilledHours,
    ).toBe(4);
    expect(
      estimateTrip(100, rate, legs, { mode: 'PER_DAY', hours: 2, days: 3 })
        ?.totalBilledHours,
    ).toBe(6);
  });
  it('no rate minimum is no minimum, not an invented figure', () => {
    expect(
      estimateTrip(100, { ...rate, minimumHours: null }, 2, {
        mode: 'PER_LEG',
      }),
    ).toMatchObject({
      totalBilledHours: 2,
      estimatedCost: 2000,
      minimumApplied: null,
    });
  });
  it('PER_DAY names missing days and refuses hours with two decimals', () => {
    const input = { originAirportId: uuid, destinationAirportId: other };
    const result = estimateSchema.safeParse({
      ...input,
      minimum: { mode: 'PER_DAY' },
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues[0]?.path).toEqual(['minimum', 'days']);
    expect(
      estimateSchema.safeParse({
        ...input,
        minimum: { mode: 'PER_TRIP', hours: 1.25 },
      }).success,
    ).toBe(false);
  });
});

function tripSetup() {
  const leg = {
    id: uuid,
    originAirportId: 'a',
    destinationAirportId: 'b',
    departureDate: null,
    departureTime: '14:30',
    departureFboId: 'f',
    arrivalFboId: 'g',
  };
  const tx = {
    trip: {
      findFirst: vi
        .fn()
        .mockResolvedValue({ type: TripType.ONE_WAY, fetEnabled: true, fetIncluded: false, legs: [leg] }),
      update: vi.fn(),
    },
    tripLeg: {
      findFirst: vi.fn().mockResolvedValue(leg),
      update: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    airport: { findFirst: vi.fn().mockResolvedValue({ icao: 'KTEB' }) },
    auditLog: { create: vi.fn() },
  };
  const airports = { findOne: vi.fn().mockResolvedValue({ country: 'USA' }), usable: vi.fn(), assertFbo: vi.fn() };
  const service = new TripsService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    airports as never,
    {} as never,
    {} as never,
  );
  return { service, tx, airports, leg };
}

describe('B8 FBO and itinerary legs', () => {
  it('checks the airport through usable on FBO creation', async () => {
    const airports = {
      usable: vi.fn().mockRejectedValue(new BadRequestException('archived')),
    };
    const create = vi.fn();
    const service = new AirportFbosService(
      { airportFbo: { create } } as never,
      airports as never,
      {} as never,
    );
    await expect(
      service.create(owner, { airportId: uuid, name: 'FBO' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(airports.usable).toHaveBeenCalledWith(uuid, 'FBO');
    expect(create).not.toHaveBeenCalled();
  });
  it('a default FBO must be live and belong to the airport', async () => {
    const prisma = {
      airport: {
        findFirst: vi.fn().mockResolvedValue({ id: uuid, defaultFboId: null }),
      },
      airportFbo: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: 'f', airportId: other, deletedAt: null }),
      },
    };
    const service = new AirportsService(prisma as never, {} as never);
    await expect(
      service.update(owner, uuid, { defaultFboId: 'f' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('omitted FBO fields keep both FBOs', async () => {
    const { service, tx, leg, airports } = tripSetup();
    await service.updateLegsFromItinerary(tx as never, owner, 'trip', [
      { id: leg.id, originAirportId: 'a', destinationAirportId: 'b' },
    ]);
    const written = tx.tripLeg.update.mock.calls[0]?.[0].data;
    expect(written).not.toHaveProperty('departureFboId');
    expect(written).not.toHaveProperty('arrivalFboId');
    expect(airports.assertFbo).not.toHaveBeenCalled();
  });
  it('changing an airport clears only that side; preserves dates and times', async () => {
    const { service, tx, leg } = tripSetup();
    await service.updateLegsFromItinerary(tx as never, owner, 'trip', [
      { id: leg.id, originAirportId: 'c', destinationAirportId: 'b' },
    ]);
    expect(tx.tripLeg.update.mock.calls[0]?.[0].data).toMatchObject({
      departureFboId: null,
      departureTime: '14:30',
    });
    expect(tx.tripLeg.update.mock.calls[0]?.[0].data).not.toHaveProperty(
      'arrivalFboId',
    );
  });
  it('rejects a leg FBO at another airport before writing the leg', async () => {
    const { service, tx, leg, airports } = tripSetup();
    airports.assertFbo.mockRejectedValue(
      new BadRequestException('wrong airport'),
    );
    await expect(
      service.updateLegsFromItinerary(tx as never, owner, 'trip', [
        {
          id: leg.id,
          originAirportId: 'a',
          destinationAirportId: 'b',
          arrivalFboId: 'wrong',
        },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.tripLeg.update).not.toHaveBeenCalled();
  });
  it('unknown and other-trip leg ids are refused', async () => {
    const { service, tx } = tripSetup();
    await expect(
      service.updateLegsFromItinerary(tx as never, owner, 'trip', [
        { id: other, originAirportId: 'a', destinationAirportId: 'b' },
      ]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('requires Trips · Edit before any trip query', async () => {
    const { service, tx } = tripSetup();
    await expect(
      service.updateLegsFromItinerary(
        tx as never,
        { ...owner, access: {} },
        'trip',
        [],
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.trip.findFirst).not.toHaveBeenCalled();
  });
  it('itinerary delegates leg edits inside its own transaction', async () => {
    const tx = { itinerary: { update: vi.fn() } };
    const prisma = {
      itinerary: {
        findFirst: vi
          .fn()
          .mockResolvedValue({
            id: uuid,
            tripId: 'trip',
            trip: { reference: 42, deletedAt: null },
          }),
      },
      $transaction: vi.fn((fn) => fn(tx)),
    };
    const trips = { updateLegsFromItinerary: vi.fn() };
    const service = new ItinerariesService(
      prisma as never,
      { record: vi.fn() } as never,
      trips as never,
      {} as never,
      {} as never,
    );
    vi.spyOn(service, 'findOne').mockResolvedValue({} as never);
    const edits = [
      { id: uuid, originAirportId: 'a', destinationAirportId: 'b' },
    ];
    await service.update(owner, uuid, { legs: edits });
    expect(trips.updateLegsFromItinerary).toHaveBeenCalledWith(
      tx,
      owner,
      'trip',
      edits,
      undefined,
    );
    expect(tx.itinerary.update).toHaveBeenCalled();
  });
});

describe('B8 notification switch', () => {
  it('off keeps the bell and reports nobody emailed', async () => {
    const createMany = vi.fn();
    const mail = { sendNotification: vi.fn() };
    const service = new NotificationsService(
      {
        user: {
          findMany: vi
            .fn()
            .mockResolvedValue([{ id: 'a', email: 'a@example.com' }]),
        },
        notification: { createMany },
      } as never,
      mail as never,
      { read: async () => ({ notificationEmailsEnabled: false }) } as never,
    );
    expect(
      await service.notify(['a'], { kind: 'TRIP_ASSIGNED', title: 'Assigned' }),
    ).toEqual({ notified: 1, emailed: [] });
    expect(createMany).toHaveBeenCalledOnce();
    expect(mail.sendNotification).not.toHaveBeenCalled();
  });
});

it('B8 assignment notifies the newly assigned broker and keeps the task', async () => {
  const notify = vi.fn().mockResolvedValue({ notified: 1, emailed: ['new-broker'] });
  const create = vi.fn();
  const prisma = { client: { findUnique: vi.fn().mockResolvedValue({ firstName: 'Alex', lastName: 'Morgan' }) }, user: { findUnique: vi.fn() }, task: { create } };
  const service = new TripsService(prisma as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never, { notify } as never);
  await (service as unknown as { notifyBrokerAssigned: (...args: unknown[]) => Promise<void> }).notifyBrokerAssigned(owner, 'trip', 42, 'new-broker', 'client', null);
  expect(notify).toHaveBeenCalledWith(['new-broker'], expect.objectContaining({ kind: 'TRIP_ASSIGNED', link: '/dashboard/trips/trip' }));
  expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ assigneeId: 'new-broker', systemKind: 'TRIP_ASSIGNED' }) }));
});
