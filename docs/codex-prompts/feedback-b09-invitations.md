# Codex prompt — Feedback B9: invitations by link, admin password resets

Start a **new** Codex chat (GPT-6.1 Sol, high effort, "Ask for approval"),
opened on the repository root, and paste the launcher from the reply that
pointed you here.

---

## What this batch is

Ari's answer to Q15 (`reviews/Tribeca_Jets_CRM_Developer_Responses.pdf`):

> "Allow team members to set their own passwords through a secure
> invitation link. Super admins must be able to initiate a password reset
> or require a user to reset their password. For security, existing
> passwords should never be visible or retrievable, even by a super admin."

This **reverses the owner's 6 Oct 2026 decision** that the inviter types
the first password and the invitation email carries it. Three things:

| # | Item |
|---|---|
| 1 | **Invitation by link.** The inviter no longer sets a password. The email carries a single-use link; the invitee sets their own password on a page, which activates the account. Resend and withdraw work on a pending invitation. |
| 2 | **Send a password reset.** An authorised admin emails a user a single-use link to set a new password. |
| 3 | **Require a password reset.** An authorised admin flags an account; its sessions end, and at the next sign-in the person must change their password before they can use anything. |

Tracker: `#35 invite part` and R1 Ari Q2 in `docs/FEEDBACK_TRACKER.md`;
plan: `docs/FEEDBACK_IMPLEMENTATION_PLAN.md` → "Re-plan" → B9. **One
migration.**

Read AGENTS.md in full first. The sections most in play: "Account status
is administrative, and `INVITED` is not a decision", "A session is one
device, and only theft ends them all", "Sign-in is limited only by its
failures", "Permissions are per person", "Authority is never a role check
in a service", "The permissions ship with the session", and the
Postman rules.

## What exists today (read it before changing it)

- `users/dto` `inviteUserSchema` requires `password` (comment ~93 explains
  the 6 Oct decision). `UsersService.invite()` (~394) hashes it, creates
  the row `INVITED`, audits `user.invited`, and `sendInvitation()` (~457)
  mails it via `MailService.sendInvitation(email, firstName, inviterName,
  password)` — the template prints the password. With the `log` driver
  the response notice tells the admin to hand the password over.
- `AuthService.validateCredentials` (~150) promotes `INVITED → ACTIVE` on
  the first successful sign-in (`via: first_sign_in`).
  `completePasswordReset` (~511) also promotes an INVITED account.
- Forgot password is **code-based**: `/auth/forgot-password`, `/verify`,
  `/resend`, `/reset-password`, a challenge cookie, a 6-digit code in
  `VerificationCode` (purpose `PASSWORD_RESET`). It stays exactly as it is.
- `VerificationCode` has an unused purpose **`INVITATION`** (kept for a
  legacy row — see the comment on the enum). `codeHash` is required today.
- `users.passwordHash` is `String` (not null).
- Users permissions: `USERS` actions `VIEW, CREATE ("Invite users"), EDIT
  ("Edit / suspend users"), MANAGE_ACCESS`. `assertMayAdminister` refuses
  acting on a SUPER_ADMIN unless you are one (identity — the owner rule).
  `DELETE /users/:id/invitation` withdraws a pending invitation.
- Frontend: `components/users-roles/UserForm.jsx` (invite + edit form,
  has the password field), `components/table/users-roles/*` (table,
  row actions), `WithdrawInvitationDialog.jsx`; auth pages under
  `app/(auth)/` (`forgot-password`, `reset-password`).
- `WEB_APP_URL` (`config/configuration.ts` → `webAppUrl`) is the web
  app's origin — the base for links in emails.

## Migration (one, hand-written, read before it ships)

1. `ALTER TYPE "VerificationPurpose" ADD VALUE 'PASSWORD_LINK';`
2. `verification_codes.codeHash` → `DROP NOT NULL` (a link row has no
   code; its token's hash is `challengeHash`, already unique).
3. `users.passwordChangeRequired boolean NOT NULL DEFAULT false`.
4. Grant nothing: `USERS · RESET_PASSWORD` is a **new** power, not one
   taken over from anyone, so no grant migration (AGENTS: the grant rule is
   for an action that takes over an existing power). Say so in the report.

## The link token (one shared mechanism for items 1 and 2)

A small service in `modules/auth/` — `PasswordLinkService` — so there is
**one** implementation:

- `issue(tx?, userId, purpose: 'INVITATION' | 'PASSWORD_LINK')`:
  generates 32 random bytes (`crypto.randomBytes`, base64url), stores
  **only its SHA-256** in `challengeHash` with `codeHash: null`,
  `expiresAt` = now + **7 days** for an invitation, **24 hours** for a
  reset link. **Every earlier unconsumed link of the same purpose for that
  user is consumed in the same transaction** (a resend makes the old link
  dead). Returns the raw token once — it is never stored or logged.
- URL: `${webAppUrl}/set-password?token=<token>`. Never log it; never
  return it in an API response (the `log` mail driver printing the email
  body is the only place it appears in development).
- `check(token)` → the row if unconsumed, unexpired and the user is not
  deleted; otherwise one generic "This link has expired or was already
  used" (never say which).
- `redeem(token, password)` in one transaction: re-check, set the new
  `passwordHash` (`AuthService.hashPassword`, `passwordSchema`), consume
  the link, clear `passwordChangeRequired`, **end every session** (a
  password set by link is a reset — AGENTS: a password reset ends every
  device), and:
  - purpose `INVITATION` and status `INVITED` → `ACTIVE`, audit
    `user.invitation_accepted` with `via: link`;
  - purpose `PASSWORD_LINK` → audit `user.password_reset` with
    `via: admin_link`. **A `SUSPENDED` account stays suspended** (AGENTS:
    "neither a password reset nor a sign-in is a route around a
    suspension") and an `INVITED` one is not promoted by a reset link.
  - Never write the password or the token into the audit metadata.

## Public routes (auth controller)

- `POST /auth/set-password/check` `{ token }` → `{ purpose, firstName }`
  — what the page needs to say "Welcome, Sam — choose your password" or
  "Set a new password". `@Public()`, `@RateLimit` like the other public
  fixed limits (with the env multiplier). 400 with the generic message on
  a bad token.
- `POST /auth/set-password` `{ token, password }` → 200 `{ success }`.
  Same decorators. Does **not** sign the person in; the page sends them to
  sign-in, where two-factor and every other rule apply as usual.
- Both bodies are Zod DTOs; the token is a bounded string (≤ 128 chars).
  Tokens travel in the body, never the query string of an API call.

## 1. Invitation by link

- `inviteUserSchema`: **remove `password`**. Rewrite the comment block to
  say the invitee sets their own password through a link (Ari Q15, 3 Dec
  2026), replacing the 6 Oct note.
- `invite()`: create the row `INVITED` with `passwordHash` = the hash of a
  random 32-byte secret that is discarded at once (an unusable password —
  keeps the column non-null and makes sign-in fail with the ordinary
  "wrong email or password" until the link is used). Issue an `INVITATION`
  link in the same transaction as the create; email it after commit.
- `MailService.sendInvitation(email, firstName, inviterName, url)`: the
  template (B5 shell, `renderEmail`) says who invited them, has a
  **"Set your password"** button to the URL, and says the link works once
  and expires in 7 days. **No password anywhere.** Delete the "change this
  password after you sign in" notice.
- `log` driver notice in the response: "No mail server is configured, so
  no invitation email was sent. The link is in the API server's log."
- **`POST /users/:id/invitation/resend`** — `@RequireAccess(Module.USERS,
  Action.CREATE)`; only while the account is `INVITED` (409 otherwise,
  naming the status); `assertMayAdminister`; issues a fresh link (the old
  one dies) and re-sends; audit `user.invitation_resent`. Returns the same
  `{ emailSent, notice }` shape as invite.
- **Legacy invitations** (rows invited before B9, holding a password the
  inviter set): leave `validateCredentials`' first-sign-in promotion in
  place so they still work. Comment it as legacy. Resend gives them a link
  too.

## 2. Send a password reset

- New catalogue action **`RESET_PASSWORD`** on `USERS`
  (`access.catalogue.ts`), label **"Reset passwords"**. Super Admin holds
  every action already. **Admin: optional, not a default** — override
  `USERS` in `ADMIN_GRANTS` so the owner grants it per person (Ari named
  super admins). Locked for Broker, Assistant, Referral Agent. Frontend
  name in `lib/access.js`. AGENTS: "A new action or module is a line in
  the catalogue, a decision per role, and the check on its route".
- **`POST /users/:id/password-reset`** — `@RequireAccess(Module.USERS,
  Action.RESET_PASSWORD)`, `@HttpCode(200)`. Refused:
  - on yourself (400: "Use My Account to change your own password");
  - by `assertMayAdminister` (a SUPER_ADMIN target needs a SUPER_ADMIN);
  - on `INVITED` (409: "Resend the invitation instead");
  - on `SUSPENDED` (409: "Reactivate the account first").
  Issues a `PASSWORD_LINK`, emails it (`MailService.sendPasswordResetLink`
  — "<admin name> sent you a link to set a new password", button, expires
  in 24 hours, "If you weren't expecting this, tell your administrator"),
  audits `user.password_reset_sent`. Existing sessions are **not** ended
  by sending (the link might never be used); they end when it is redeemed.

## 3. Require a password reset

- **`POST /users/:id/require-password-change`** — same permission and the
  same refusals (yourself, owner rule, INVITED, SUSPENDED). Sets
  `passwordChangeRequired = true`, **revokes every session of that user**
  with `TokenService.revokeAllForUser(userId)` (the existing function —
  don't write a second one), audits `user.password_change_required`.
  Without that, a refresh token already in a browser keeps working until
  the access token expires; the guard below closes the gap anyway.
  Idempotent: already required → 200, no second audit row.
- **Enforcement, on the server** (the boundary — the screen is a
  convenience):
  - `JwtStrategy` already loads the user per request; carry
    `passwordChangeRequired` on `AuthenticatedUser`.
  - A check in the global guard chain (extend `JwtAuthGuard`, or a small
    guard registered right after it in `app.module.ts`): when the flag is
    set, every authenticated route answers **403** with
    `{ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change your password to
    continue' }` **except** routes marked with a new decorator
    `@AllowedWhilePasswordChangeRequired()` — put it on `GET /auth/me`,
    `POST /auth/change-password`, `POST /auth/logout`, `POST
    /auth/activity`. `@Public()` routes are unaffected.
  - `POST /auth/change-password` (current password + new) clears the
    flag in the same write, as does `redeem()` and the code-based
    `completePasswordReset`.
  - `GET /auth/me` returns `passwordChangeRequired`.
  - The WhatsApp assistant: a Super Admin with the flag set gets **no
    reply** (add it to the gates in `WhatsappService` beside "still an
    active SUPER_ADMIN"). Note in the report.
- `PATCH /users/:id` must not accept the flag (it is set only by this
  route and cleared only by a password change).
- Users list and detail selects return `passwordChangeRequired`.

## Frontend

- **`/set-password` page** in `app/(auth)/` (the auth layout, like
  forgot-password). Reads `token` from the URL, calls the check route:
  - valid → "Welcome, <first name>. Choose your password" (invitation) or
    "Set a new password" (reset); password + confirm with `CommonInput`
    `type="password"` and the same strength rules the reset page shows
    (reuse its component — do not copy it); submit → success state
    ("Your password is set") with a button to `/sign-in`.
  - invalid → the generic message and, for context, "Ask your
    administrator to send a new link."
  - `<meta name="referrer" content="no-referrer" />` on this page (the
    token is in the URL), via the route's metadata.
  - `proxy.js`: `/set-password` is reachable without a session and is not
    redirected away when one exists (a signed-in admin may click a link
    meant for someone else — the page simply works for the token).
- **`UserForm.jsx`**: the invite form loses the password field (and its
  confirm, if any). The success toast says the invitation link was sent;
  with `emailSent: false` it shows the notice.
- **Users table row actions** (shared `getRowActions` for table and card):
  - INVITED: **Resend invitation** (`USERS · CREATE`), beside Withdraw.
  - ACTIVE: **Send password reset** and **Require password change**
    (`USERS · RESET_PASSWORD`), each behind `ConfirmDialog` naming the
    person; hidden on your own row and, unless you are a Super Admin, on a
    Super Admin's row (mirrors the server; hide, do not disable).
  - A **"Must change password"** badge (`StatusBadge`, a theme token) on
    rows with the flag.
  - Hooks own the toasts and invalidation (AGENTS).
- **Forced change.** When `/auth/me` says `passwordChangeRequired`, or any
  API call answers `PASSWORD_CHANGE_REQUIRED` (handle it once, in the
  axios layer), send the person to **`/change-password`** — a page in
  the auth layout with the existing change-password form (current, new,
  confirm — reuse the My Account component), the line "Your administrator
  asked you to set a new password", and Sign out. On success →
  `/auth/me` refetched → their home (`landingFor`). `AreaGate` and
  `proxy.js` must not bounce them away from it.

## Tests (vitest)

- Link: only the hash is stored; check/redeem refuse expired, consumed,
  unknown and deleted-user tokens with the same message; a resend kills
  the old link; redeem sets the password, consumes, clears the flag and
  revokes sessions.
- Invitation: invite has no password; redeem `INVITATION` promotes
  `INVITED → ACTIVE` (audit `via: link`); a legacy invitee's first sign-in
  still promotes.
- Reset link: refusals (self, owner rule, INVITED, SUSPENDED); redeeming
  on an account suspended after the link was sent leaves it SUSPENDED.
- Require: sets the flag and revokes sessions; the guard returns 403
  `PASSWORD_CHANGE_REQUIRED` on an ordinary route and lets the four
  allowed routes through; change-password clears it.
- Catalogue: `RESET_PASSWORD` optional for Admin, locked for the rest.
- Neither the token nor the password appears in any audit row (assert on
  the metadata).

## Postman (write the builders; do not run them)

`02 · Users` (via `builder_common`): invite without `password`; resend
invitation (200, 409 on an active account); send password reset (200,
400 self, 403 without the permission, 409 invited / suspended); require
password change (200; then a request as that user → `403 ·
PASSWORD_CHANGE_REQUIRED`). `01 · Auth`: set-password check and set (400
bad token); the success example needs a real token — capture it in the
builder from the `log`-driver API's output the way the 2FA examples read
their code (see the Postman rules: the 4100 API runs with
`MAIL_DRIVER=log`). Every probe user is on `example.com` and is suspended
or withdrawn in a teardown request. Do not run builders or Newman.

## Docs (same pass)

- **`AGENTS.md` → "Account status is administrative, and `INVITED` is not
  a decision"**: rewrite the INVITED paragraph — since 3 Dec 2026 (Ari
  Q15) the invitee sets their own password through a single-use link (7
  days); redeeming it promotes INVITED → ACTIVE; first-sign-in promotion
  survives only for invitations sent before B9. Add the reset link (24
  hours) and "Require password change" (flag, sessions ended, server
  refuses everything but the four routes until changed), and that no
  password or token is ever shown, returned or logged. Keep the
  suspension rule as it is.
- `docs/MODULE_FEATURE_STATUS.md`: Users & Roles, Auth.
- Do **not** edit `HANDOFF.md`, `docs/FEEDBACK_TRACKER.md`,
  `docs/DEVELOPER_TEST_CHECKLIST.md`, `docs/feedback-replies/` or
  `reply-to-ari.txt`.

Then run and paste:

```
cd Backend
npx prisma generate
npm run lint
npx tsc --noEmit
npm test
cd ../Frontend
npm run lint
npm run build
```

Before calling it done: grep both apps for `password` in the invite path
(DTO, service, mail template, form) — none may remain — and for any
`logger` call near the token.

## Report

Write it to `docs/codex-reports/feedback-b09-invitations.txt`, with a
short summary in chat:

1. Files changed, one line each.
2. Per item: done / partly / not done, and any mismatch with the code.
3. The migration SQL in full.
4. Where the password-change check sits in the guard chain.
5. Decisions left to you, and anything the brief did not cover.
6. Run output (counts).
7. Confirmation: nothing committed, migration not applied, no database or
   `.env` touched, builders and Newman not run (`git status`).
