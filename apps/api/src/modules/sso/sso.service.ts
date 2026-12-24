import { createHash } from 'node:crypto';
import { env } from '../../config/env';
import { query, queryOne, withTransaction } from '../../db/client';
import { randomToken, sha256, sha256Hex } from '../../lib/crypto';
import { slugify, validateSlug } from '../../lib/slug';
import type { MemberRole } from '../../types/domain';

export const OIDC_STATE_COOKIE = 'as_oidc_state';

export interface PlatformMembership {
  business_id: string;
  business_name: string;
  business_slug: string;
  role: 'owner' | 'admin' | 'staff';
  apps: string[];
}

export interface PlatformClaims {
  sub: string;
  email: string;
  name: string;
  email_verified?: boolean;
  memberships?: PlatformMembership[];
}

interface AuthStateRow {
  id: string;
  code_verifier: string;
  business_id: string | null;
  slug: string | null;
  return_to: string | null;
}

function mapRole(role: PlatformMembership['role']): MemberRole {
  return role;
}

export async function createAuthorizationRequest(params: {
  businessId?: string;
  slug?: string;
  returnTo?: string;
}): Promise<{ authorizeUrl: string; state: string }> {
  const state = randomToken(32);
  const codeVerifier = randomToken(48);
  const codeChallenge = createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await query(
    `
      insert into oidc_auth_states (
        state_hash, code_verifier, business_id, slug, return_to, expires_at
      )
      values ($1, $2, $3, $4, $5, $6)
    `,
    [
      sha256Hex(state),
      codeVerifier,
      params.businessId ?? null,
      params.slug ?? null,
      params.returnTo ?? null,
      expiresAt,
    ],
  );

  const issuer = env.OIDC_ISSUER.replace(/\/+$/, '');
  const url = new URL(`${issuer}/protocol/openid-connect/auth`);
  url.searchParams.set('client_id', env.OIDC_CLIENT_ID);
  url.searchParams.set('redirect_uri', env.OIDC_REDIRECT_URI);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', env.OIDC_SCOPES);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  return { authorizeUrl: url.toString(), state };
}

export async function consumeAuthState(state: string): Promise<AuthStateRow | null> {
  const row = await queryOne<AuthStateRow>(
    `
      delete from oidc_auth_states
      where state_hash = $1 and expires_at > now()
      returning id, code_verifier, business_id, slug, return_to
    `,
    [sha256Hex(state)],
  );
  return row ?? null;
}

interface KeycloakUserInfo {
  sub?: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  email_verified?: boolean;
}

interface PlatformContextResponse {
  user?: { id?: string; email?: string; name?: string };
  memberships?: PlatformMembership[];
}

async function exchangeCode(code: string, codeVerifier: string): Promise<PlatformClaims> {
  const issuer = env.OIDC_ISSUER.replace(/\/+$/, '');
  const basic = Buffer.from(
    `${env.OIDC_CLIENT_ID}:${env.OIDC_CLIENT_SECRET}`,
  ).toString('base64');
  const tokenResponse = await fetch(`${issuer}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: `Basic ${basic}`,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: env.OIDC_REDIRECT_URI,
      code_verifier: codeVerifier,
    }),
  });

  if (!tokenResponse.ok) {
    const detail = await tokenResponse.text();
    throw new Error(`No se pudo canjear el código OIDC en Keycloak: ${detail.slice(0, 200)}`);
  }

  const tokens = (await tokenResponse.json()) as { access_token?: string };
  if (!tokens.access_token) throw new Error('Keycloak no devolvió access_token');

  const userinfoResponse = await fetch(`${issuer}/protocol/openid-connect/userinfo`, {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  });
  if (!userinfoResponse.ok) throw new Error('No se pudo leer el perfil de Keycloak');
  const profile = (await userinfoResponse.json()) as KeycloakUserInfo;
  if (!profile.sub || !profile.email) throw new Error('Perfil Keycloak incompleto');
  if (profile.email_verified === false) {
    throw new Error('El correo de Aytencargo aún no está verificado');
  }

  const contextResponse = await fetch(
    new URL('/api/apps/context', env.PLATFORM_URL),
    { headers: { authorization: `Bearer ${tokens.access_token}` } },
  );
  if (!contextResponse.ok) {
    const detail = await contextResponse.text();
    throw new Error(`No se pudo obtener el contexto de Aytencargo: ${detail.slice(0, 200)}`);
  }
  const context = (await contextResponse.json()) as PlatformContextResponse;
  if (!context.user?.id || !context.user.email) {
    throw new Error('Aytencargo no devolvió el usuario del contexto');
  }

  return {
    sub: context.user.id,
    email: context.user.email,
    name:
      context.user.name ||
      profile.name ||
      profile.preferred_username ||
      context.user.email.split('@')[0] ||
      context.user.email,
    email_verified: true,
    memberships: context.memberships ?? [],
  };
}

async function freeSlug(
  platformSlug: string,
  fallback: string,
  platformBusinessId: string,
): Promise<string> {
  let base: string;
  try {
    base = validateSlug(platformSlug || fallback);
  } catch {
    base = validateSlug(slugify(fallback) || `negocio-${platformBusinessId.slice(0, 6)}`);
  }
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const existing = await queryOne<{ id: string }>(
      'select id from businesses where slug = $1 limit 1',
      [candidate],
    );
    if (!existing) return candidate;
  }
  return `${base}-${platformBusinessId.slice(0, 6)}`;
}

async function ensureBusinessForMembership(
  membership: PlatformMembership,
): Promise<{ id: string; slug: string }> {
  const existing = await queryOne<{ id: string; slug: string }>(
    'select id, slug from businesses where platform_business_id = $1 limit 1',
    [membership.business_id],
  );
  if (existing) {
    await query(
      'update businesses set name = $2, updated_at = now() where id = $1',
      [existing.id, membership.business_name],
    );
    return existing;
  }

  const slug = await freeSlug(
    membership.business_slug,
    membership.business_name,
    membership.business_id,
  );

  return withTransaction(async (client) => {
    const inserted = await client.query<{ id: string; slug: string }>(
      `insert into businesses (platform_business_id, slug, name)
       values ($1, $2, $3)
       returning id, slug`,
      [membership.business_id, slug, membership.business_name],
    );
    const business = inserted.rows[0];
    if (!business) throw new Error('No se pudo crear el negocio en Store');
    return business;
  });
}

export async function completeAuthorization(params: {
  code: string;
  codeVerifier: string;
  requestedBusinessId: string | null;
  requestedSlug: string | null;
  returnTo: string | null;
  ip?: string;
  userAgent?: string;
}): Promise<
  | { ok: true; redirectTo: string; sessionToken: string; csrfToken: string }
  | { ok: false; platformRedirect: string }
> {
  const claims = await exchangeCode(params.code, params.codeVerifier);
  const memberships = claims.memberships ?? [];
  const storeMemberships = memberships.filter((membership) =>
    membership.apps.includes('store'),
  );

  await query(
    `
      insert into platform_profiles (id, email, display_name, updated_at)
      values ($1, $2, $3, now())
      on conflict (id)
      do update set email = excluded.email,
                    display_name = excluded.display_name,
                    updated_at = now()
    `,
    [claims.sub, claims.email.toLowerCase(), claims.name || claims.email],
  );

  const requestedById = params.requestedBusinessId
    ? storeMemberships.find((membership) => membership.business_id === params.requestedBusinessId)
    : undefined;
  const requestedBySlug = params.requestedSlug
    ? storeMemberships.find((membership) => membership.business_slug === params.requestedSlug)
    : undefined;

  if ((params.requestedBusinessId || params.requestedSlug) && !requestedById && !requestedBySlug) {
    const businessId = params.requestedBusinessId;
    return {
      ok: false,
      platformRedirect: `${env.PLATFORM_URL}/mi-negocio${
        businessId ? `?negocio=${businessId}&store=required` : '?store=required'
      }`,
    };
  }

  const synced: Array<{
    membership: PlatformMembership;
    businessId: string;
    slug: string;
    role: MemberRole;
  }> = [];

  for (const membership of storeMemberships) {
    const business = await ensureBusinessForMembership(membership);
    const role = mapRole(membership.role);
    await query(
      `
        insert into business_members (business_id, user_id, role)
        values ($1, $2, $3)
        on conflict (business_id, user_id)
        do update set role = excluded.role, updated_at = now()
      `,
      [business.id, claims.sub, role],
    );
    synced.push({ membership, businessId: business.id, slug: business.slug, role });
  }

  const selected =
    synced.find((item) => item.membership.business_id === params.requestedBusinessId) ??
    synced.find((item) => item.membership.business_slug === params.requestedSlug) ??
    synced[0];

  const sessionToken = randomToken(32);
  const csrfToken = randomToken(24);
  const ttlDays = 30;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  await query(
    `
      insert into user_sessions (
        user_id, token_hash, csrf_token_hash, expires_at,
        ttl_days, remember_me, ip, user_agent
      )
      values ($1, $2, $3, $4, $5, true, $6, $7)
    `,
    [
      claims.sub,
      sha256(sessionToken),
      sha256(csrfToken),
      expiresAt,
      ttlDays,
      params.ip ?? null,
      params.userAgent ?? null,
    ],
  );

  const safeReturn =
    params.returnTo && params.returnTo.startsWith('/') && !params.returnTo.startsWith('//')
      ? params.returnTo
      : null;
  const redirectTo = safeReturn ?? (selected ? `/${selected.slug}/panel` : '/');

  return { ok: true, redirectTo, sessionToken, csrfToken };
}
