import type { Prisma } from '../../generated/prisma/client.js';
export const FBO_SELECT = {
  id: true,
  airportId: true,
  name: true,
  addressLine: true,
  city: true,
  region: true,
  postalCode: true,
  country: true,
  phone: true,
  email: true,
} satisfies Prisma.AirportFboSelect;
