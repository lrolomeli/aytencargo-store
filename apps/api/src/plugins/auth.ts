import type { FastifyRequest } from 'fastify';
import { queryOne } from '../db/client';
import { safeEqual, sha256 } from '../lib/crypto';
import { forbidden, notFound, unauthorized } from '../lib/errors';
import type { AuthContext, BusinessAccess } from '../types/fastify';
import type { BusinessRow, MemberRole } from '../types/domain';

export const SESSION_COOKIE = 'as_session';
export const CSRF_COOKIE = 'as_csrf';

interface SessionRow {
  session_id: string;
  csrf_token_hash: Buffer;
  ttl_days: number;
  last_seen_at: Date | null;
  user_id: string;
  email: string;
  display_name: string;
}

export async function authenticate(request: FastifyRequest): Promise<void> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) throw unauthorized();

  const row = await queryOne<SessionRow>(
    `
      select
        s.id as session_id,
        s.csrf_token_hash,
        s.ttl_days,
        s.last_seen_at,
        s.user_id,
        p.email,
        p.display_name
      from user_sessions s
      join platform_profiles p on p.id = s.user_id
      where s.token_hash = $1
        and s.revoked_at is null
        and s.expires_at > now()
      limit 1
    `,
    [sha256(token)],
  );

  if (!row) throw unauthorized();

  const auth: AuthContext = {
    sessionId: row.session_id,
    csrfTokenHash: row.csrf_token_hash,
    user: {
      id: row.user_id,
      email: row.email,
      displayName: row.display_name,
      isPlatformAdmin: false,
      emailVerified: true,
    },
  };
  request.auth = auth;

  const stale =
    !row.last_seen_at ||
    row.last_seen_at.getTime() < Date.now() - 5 * 60 * 1000;
  if (stale) {
    await queryOne(
      `
        update user_sessions
        set last_seen_at = now(),
            expires_at = least(
              now() + ($2 || ' days')::interval,
              created_at + interval '90 days'
            )
        where id = $1 and revoked_at is null
      `,
      [row.session_id, row.ttl_days],
    );
  }
}

export async function requireCsrf(request: FastifyRequest): Promise<void> {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const auth = request.auth;
  if (!auth) throw unauthorized();

  const token = request.headers['x-csrf-token'];
  if (typeof token !== 'string' || token.length < 16) {
    throw forbidden('CSRF_INVALID', 'Token CSRF ausente o inválido');
  }
  if (!safeEqual(sha256(token), auth.csrfTokenHash)) {
    throw forbidden('CSRF_INVALID', 'Token CSRF ausente o inválido');
  }
}

export async function loadBusinessAccess(
  request: FastifyRequest,
  slug: string,
  roles?: MemberRole[],
): Promise<BusinessAccess> {
  const auth = request.auth;
  if (!auth) throw unauthorized();

  const row = await queryOne<BusinessRow & { role: MemberRole }>(
    `
      select b.*, m.role
      from businesses b
      join business_members m on m.business_id = b.id
      where b.slug = $1
        and m.user_id = $2
        and b.is_active = true
      limit 1
    `,
    [slug, auth.user.id],
  );

  if (!row) throw notFound('BUSINESS_NOT_FOUND', 'Negocio no encontrado');
  if (roles && !roles.includes(row.role)) {
    throw forbidden('FORBIDDEN_ROLE', 'No tienes permisos para esta acción');
  }

  const { role, ...business } = row;
  const access: BusinessAccess = { business, role };
  request.businessAccess = access;
  return access;
}
