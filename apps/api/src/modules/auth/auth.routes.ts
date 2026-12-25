import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { env } from '../../config/env';
import { isDeliveryAdmin } from '../delivery/delivery.service';
import { query, queryOne } from '../../db/client';
import {
  authenticate,
  CSRF_COOKIE,
  requireCsrf,
  SESSION_COOKIE,
} from '../../plugins/auth';
import {
  completeAuthorization,
  consumeAuthState,
  createAuthorizationRequest,
  OIDC_STATE_COOKIE,
} from '../sso/sso.service';

function setSessionCookies(reply: FastifyReply, sessionToken: string, csrfToken: string): void {
  reply.setCookie(SESSION_COOKIE, sessionToken, {
    path: '/',
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
  });
  reply.setCookie(CSRF_COOKIE, csrfToken, {
    path: '/',
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
  });
}

async function getMe(userId: string) {
  const profile = await queryOne<{
    id: string;
    email: string;
    display_name: string;
  }>('select id, email, display_name from platform_profiles where id = $1', [userId]);
  const memberships = await query<{
    business_id: string;
    slug: string;
    name: string;
    role: 'owner' | 'admin' | 'staff';
    is_published: boolean;
  }>(
    `
      select b.id as business_id, b.slug, b.name, m.role, b.is_published
      from business_members m
      join businesses b on b.id = m.business_id
      where m.user_id = $1 and b.is_active = true
      order by b.created_at asc
    `,
    [userId],
  );

  return {
    user: {
      id: profile?.id ?? userId,
      email: profile?.email ?? '',
      displayName: profile?.display_name ?? '',
      isPlatformAdmin: false,
      emailVerified: true,
      isDeliveryAdmin: isDeliveryAdmin(profile?.email ?? ''),
    },
    memberships: memberships.map((row) => ({
      businessId: row.business_id,
      slug: row.slug,
      name: row.name,
      role: row.role,
      isPublished: row.is_published,
    })),
  };
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/auth/login', async (request, reply) => {
    const params = z
      .object({
        business_id: z.string().uuid().optional(),
        slug: z.string().trim().min(1).max(80).optional(),
        return_to: z.string().max(500).optional(),
      })
      .parse(request.query);

    const { authorizeUrl, state } = await createAuthorizationRequest({
      businessId: params.business_id,
      slug: params.slug,
      returnTo: params.return_to,
    });

    reply.setCookie(OIDC_STATE_COOKIE, state, {
      path: '/api/auth',
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      maxAge: 10 * 60,
    });
    return reply.redirect(authorizeUrl);
  });

  app.get('/api/auth/callback', async (request, reply) => {
    const params = z
      .object({
        code: z.string().optional(),
        state: z.string().optional(),
        error: z.string().optional(),
      })
      .parse(request.query);

    const clearState = () => reply.clearCookie(OIDC_STATE_COOKIE, { path: '/api/auth' });

    if (params.error) {
      clearState();
      return reply.redirect(`/?sso_error=${encodeURIComponent(params.error)}`);
    }
    if (!params.code || !params.state) {
      clearState();
      return reply.redirect('/?sso_error=invalid_callback');
    }

    const cookieState = request.cookies[OIDC_STATE_COOKIE];
    if (!cookieState || cookieState !== params.state) {
      clearState();
      return reply.redirect('/?sso_error=invalid_state');
    }

    const authState = await consumeAuthState(params.state);
    clearState();
    if (!authState) return reply.redirect('/?sso_error=state_expired');

    try {
      const result = await completeAuthorization({
        code: params.code,
        codeVerifier: authState.code_verifier,
        requestedBusinessId: authState.business_id,
        requestedSlug: authState.slug,
        returnTo: authState.return_to,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      });
      if (!result.ok) return reply.redirect(result.platformRedirect);
      setSessionCookies(reply, result.sessionToken, result.csrfToken);
      return reply.redirect(result.redirectTo);
    } catch (error) {
      request.log.error({ err: error }, 'Error en callback SSO');
      return reply.redirect('/?sso_error=sso_failed');
    }
  });

  app.get('/api/auth/me', { preHandler: [authenticate] }, async (request) => {
    return getMe(request.auth!.user.id);
  });

  app.post(
    '/api/auth/logout',
    { preHandler: [authenticate, requireCsrf] },
    async (request: FastifyRequest, reply) => {
      await query(
        'update user_sessions set revoked_at = now() where id = $1 and revoked_at is null',
        [request.auth!.sessionId],
      );
      reply.clearCookie(SESSION_COOKIE, { path: '/' });
      reply.clearCookie(CSRF_COOKIE, { path: '/' });

      const issuer = env.OIDC_ISSUER.replace(/\/+$/, '');
      const logoutUrl = new URL(`${issuer}/protocol/openid-connect/logout`);
      logoutUrl.searchParams.set('client_id', env.OIDC_CLIENT_ID);
      logoutUrl.searchParams.set(
        'post_logout_redirect_uri',
        `${env.APP_URL.replace(/\/+$/, '')}/?bye=1`,
      );
      return { logoutUrl: logoutUrl.toString() };
    },
  );
}
