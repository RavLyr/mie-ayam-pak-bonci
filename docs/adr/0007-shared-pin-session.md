# ADR-0007: One shared PIN and a long-lived session

- Status: Accepted
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §9.1, §10.1, `docs/OPERATIONS.md`

## Context

`/kelola` is used by the owner's mother, who is non-technical, on one phone, during rush hour. She will not manage usernames, passwords, roles, or 2FA. The admin surface only controls open/closed status, an info banner, and boolean stock. The data is low-stakes, but an open admin panel would let anyone mark items available or close the warung.

The app has no user accounts and must not collect personal data. A full auth system (email, password reset, roles) would be disproportionate.

## Decision

Use a **single shared 6-digit PIN** with a **7-day session cookie**:

- PIN is 6 digits, hashed with PBKDF2 + a per-install random salt; iterations stored in `settings`.
- Session cookie: `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS, 7 days, path `/api/v1/admin`.
- The session secret is random, stored in D1 `settings`, generated at first setup. The cookie carries an HMAC-signed session value derived from this secret; the secret itself never leaves D1.
- Changing the PIN rotates the session secret, invalidating all existing sessions.
- Login rate limit: 5 failures per 15 minutes per IP, stored in D1 `login_attempts`; lockout 15 minutes. The counter is updated atomically so parallel requests cannot exceed the budget, and wrong current PINs on the change-PIN form use a separate `pin:<ip>` bucket.
- `CF-Connecting-IP` is trusted only when Cloudflare populated `request.cf`; other deployments fall back to one shared `local` bucket.
- No usernames, no roles, no per-person accounts. `updated_by` is `admin` for all operator actions.
- Logout clears the cookie and rotates the session secret, revoking all sessions rather than only the current browser.
- State-changing admin requests require an `Origin` header matching the deployment origin.
- Recovery requires D1 access (see `docs/OPERATIONS.md`).

## Consequences

### Positive

- The mother logs in once and stays logged in for a week.
- No password manager, email, or reset flow.
- One secret to protect and rotate.
- Rate limiting plus a 6-digit PIN is adequate for a low-value admin panel.
- PIN change invalidates a lost phone's session.

### Negative

- Anyone with the PIN has full admin access.
- A shared PIN gives no audit trail of which person made a change.
- A 6-digit PIN is low entropy; online guessing is the main risk.
- If the phone is lost and the PIN is known, the attacker has up to 7 days of access unless the PIN is changed.
- Logging out ends the session on every device, not just the one used.
- D1 access is required for recovery.

### Mitigations

- Atomic rate limit by IP with a 15-minute lockout, plus a separate change-PIN bucket.
- PBKDF2 hashing with a per-install salt.
- `Secure` cookie on HTTPS; `HttpOnly` prevents JS access.
- Required same-origin `Origin` on state-changing requests.
- Change-PIN and logout rotate the session secret and invalidate all sessions.
- The operator is told not to share the PIN; the setup screen warns about it.
- Recovery is documented and requires D1 access.

## Alternatives considered

- **Username + password.** More standard, but adds account management and a reset flow for one user. Rejected.
- **Cloudflare Access / Zero Trust.** Strong auth, but adds a provider, email identity, and setup the mother will not manage. Rejected.
- **Magic link by email.** Requires email access on the phone and a mail provider. Rejected.
- **No auth, obscure URL.** Unacceptable; anyone with the link could close the warung or mark stock. Rejected.
- **Short session (e.g., 1 hour).** Safer, but the mother would log in constantly during rush hour. Rejected; 7 days is the compromise.
