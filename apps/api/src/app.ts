import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { ZodError } from 'zod';
import { env } from './config/env';
import { queryOne } from './db/client';
import { AppError } from './lib/errors';
import { authRoutes } from './modules/auth/auth.routes';
import { businessRoutes } from './modules/businesses/business.routes';
import { deliveryRoutes } from './modules/delivery/delivery.routes';
import { ordersRoutes } from './modules/orders/orders.routes';
import { storeProductsRoutes } from './modules/store-products/store-products.routes';

export async function buildApp() {
  const app = Fastify({
    logger: { level: env.LOG_LEVEL },
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
  });

  await app.register(cookie);
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(rateLimit, { global: false });

  app.addContentTypeParser(
    'application/json',
    { parseAs: 'buffer' },
    (_request, body, done) => {
      const buffer = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
      if (buffer.length === 0) {
        done(null, {});
        return;
      }
      try {
        done(null, JSON.parse(buffer.toString('utf8')));
      } catch (error) {
        done(error as Error, undefined);
      }
    },
  );

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      });
    }
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Revisa los datos enviados',
        details: error.flatten(),
      });
    }
    const fastifyError = error as {
      validation?: unknown;
      message?: string;
      statusCode?: number;
    };
    if (fastifyError.validation) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: fastifyError.message ?? 'Datos inválidos',
      });
    }
    if (fastifyError.statusCode === 400) {
      return reply.code(400).send({
        error: 'INVALID_REQUEST',
        message: fastifyError.message ?? 'Solicitud inválida',
      });
    }
    request.log.error({ err: error }, 'Error no controlado');
    return reply.code(500).send({
      error: 'INTERNAL_ERROR',
      message: 'Ocurrió un error inesperado',
    });
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      error: 'NOT_FOUND',
      message: `No existe la ruta ${request.method} ${request.url}`,
    });
  });

  app.get('/healthz', async () => ({ ok: true }));
  app.get('/readyz', async (request, reply) => {
    try {
      await queryOne('select 1 as ok');
      return { ok: true };
    } catch (error) {
      request.log.error({ err: error }, 'Base de datos no disponible');
      return reply.code(503).send({ ok: false });
    }
  });

  await app.register(authRoutes);
  await app.register(businessRoutes);
  await app.register(ordersRoutes);
  await app.register(storeProductsRoutes);
  await app.register(deliveryRoutes);

  return app;
}
