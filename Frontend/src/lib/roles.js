/**
 * Roles that can own a book of business — who a "broker" picker or filter
 * offers.
 *
 * The one copy. There were eight, and they disagreed: the Clients screens left
 * out ADMIN, so an administrator who owns clients could be assigned them in
 * one dialog and not found by the filter on the next screen. Import this;
 * never re-list the roles in a component.
 */
export const BROKER_ROLES = new Set(["BROKER", "ADMIN", "SUPER_ADMIN"]);

/**
 * The outside partner who refers clients (client adjustment #11). Signs in to
 * the partner portal at `/portal` and never sees the CRM — the API denies it
 * everything else; this only decides which shell to render.
 */
export const REFERRAL_AGENT = "REFERRAL_AGENT";

export function isPartnerRole(role) {
  return role === REFERRAL_AGENT;
}

/**
 * SUPER_ADMIN or ADMIN by stored role — the API's `isAdministrator`, for the
 * few rules the owner tied to who someone *is* rather than a permission
 * (changing the company's charter rates). It only decides what to render;
 * the API checks the same.
 */
export function isAdministratorRole(role) {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

/**
 * The FET-only login (B12a). The API refuses it every route outside FET
 * Accounting, its own account and its notifications, uploads included; this
 * only decides where it lands and what to render.
 */
export const ACCOUNTANT = "ACCOUNTANT";

export function isAccountantRole(role) {
  return role === ACCOUNTANT;
}

export const PORTAL_HOME = "/portal";
export const CRM_HOME = "/dashboard";
export const FET_HOME = "/dashboard/fet-accounting";
const ACCOUNTANT_AREA = [FET_HOME, "/dashboard/account", "/dashboard/notifications"];

/**
 * Where a signed-in user belongs: the portal for a partner, the CRM for staff.
 *
 * Decided by the real role (7 Oct 2026): which half of the app someone uses
 * is not a permission. When a temporary switch let it follow permissions, a
 * referral agent landed on the staff CRM's own Referrals and Commissions
 * screens.
 */
export function homeFor(role) {
  if (isPartnerRole(role)) return PORTAL_HOME;
  return isAccountantRole(role) ? FET_HOME : CRM_HOME;
}

const inArea = (path, home) => path === home || String(path ?? "").startsWith(`${home}/`);

/** Whether `path` lies inside the area `role` is allowed to use. */
export function belongsIn(role, path) {
  if (isAccountantRole(role)) return ACCOUNTANT_AREA.some((home) => inArea(path, home));
  return inArea(path, homeFor(role));
}

/**
 * Where to send someone after sign-in: the page they were bounced from when it
 * is in their own area (a broker's `?next=/dashboard/trips/…`), otherwise their
 * home. A partner holding a CRM link lands on the portal, never on a CRM page
 * whose every panel would refuse them — and a broker holding a portal link
 * lands on the CRM.
 */
export function landingFor(role, target) {
  return target && belongsIn(role, target) ? target : homeFor(role);
}
