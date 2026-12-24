import type { BusinessRow, MemberRole } from './domain';

export interface AuthContext {
  sessionId: string;
  csrfTokenHash: Buffer;
  user: {
    id: string;
    email: string;
    displayName: string;
    isPlatformAdmin: boolean;
    emailVerified: boolean;
  };
}

export interface BusinessAccess {
  business: BusinessRow;
  role: MemberRole;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
    businessAccess?: BusinessAccess;
  }
}
