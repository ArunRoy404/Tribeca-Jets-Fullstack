import { describe, expect, it, vi } from 'vitest';
import { FlightTrackingService } from './flight-tracking.service.js';
import { resolveAccess } from '../../common/authorization/access.js';
import { UserRole } from '../../generated/prisma/enums.js';
const user = {
  id: 'staff',
  role: UserRole.BROKER,
  email: 'staff@example.com',
  access: resolveAccess(UserRole.BROKER, null),
};
function build(
  changed = true,
  brokerId: string | null = 'broker',
  enabled = true,
) {
  const row = {
    id: 'leg',
    sequence: 2,
    flightStatus: 'DELAYED',
    estimatedArrival: '14:30',
    originAirport: { icao: 'KTEB' },
    destinationAirport: { icao: 'KMIA' },
    trip: {
      id: 'trip',
      reference: 42,
      assignedBroker: brokerId ? { id: brokerId } : null,
      invoices: [],
      _count: { legs: 2 },
      itinerary: null,
      fetRate: 0,
    },
  };
  const notifications = { notify: vi.fn() };
  const settings = {
    read: vi.fn().mockResolvedValue({ flightAlertsToBrokers: enabled }),
  };
  const trips = {
    updateFlight: vi
      .fn()
      .mockImplementation(async (_user, _id, _dto, callback) => {
        await callback(row, changed);
        return row;
      }),
  };
  return {
    service: new FlightTrackingService(
      trips as never,
      notifications as never,
      settings as never,
    ),
    notifications,
    settings,
    trips,
  };
}

describe('flight status notification after commit', () => {
  it('tells the broker of an actual status change with route and 24-hour estimate', async () => {
    const { service, notifications } = build();
    await service.update(user, 'leg', { flightStatus: 'DELAYED' });
    expect(notifications.notify).toHaveBeenCalledWith(['broker'], {
      kind: 'FLIGHT_STATUS',
      title: 'TJ-42 leg 2 KTEB–KMIA: delayed',
      body: 'Estimated arrival: 14:30',
      link: '/dashboard/trips/trip',
      actorId: 'staff',
    });
  });
  it.each([
    [false, 'broker', true],
    [true, 'staff', true],
    [true, null, true],
    [true, 'broker', false],
  ])(
    'skips unchanged, own changes, no broker and disabled alerts (%s %s %s)',
    async (changed, broker, enabled) => {
      const { service, notifications } = build(changed, broker, enabled);
      await service.update(user, 'leg', { estimatedArrival: '14:30' });
      expect(notifications.notify).not.toHaveBeenCalled();
    },
  );
  it('failed settings or notification delivery never fails the committed update', async () => {
    const { service, settings, notifications } = build();
    settings.read.mockRejectedValueOnce(new Error('private'));
    await expect(service.update(user, 'leg', {})).resolves.toBeDefined();
    notifications.notify.mockRejectedValueOnce(new Error('private'));
    await expect(service.update(user, 'leg', {})).resolves.toBeDefined();
  });
  it('a failed write never triggers an alert', async () => {
    const { service, trips, notifications } = build();
    trips.updateFlight.mockRejectedValue(new Error('write failed'));
    await expect(service.update(user, 'leg', {})).rejects.toThrow(
      'write failed',
    );
    expect(notifications.notify).not.toHaveBeenCalled();
  });
});
