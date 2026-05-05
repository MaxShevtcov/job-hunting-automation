import 'reflect-metadata';
import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe, ClassSerializerInterceptor } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // ── Structured logging ────────────────────────────────────────────
  app.useLogger(app.get(Logger));

  // ── Security middleware ───────────────────────────────────────────
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
        },
      },
    }),
  );

  // ── Global prefix & CORS ─────────────────────────────────────────
  const config = app.get(ConfigService);
  const apiPrefix = config.get<string>('app.apiPrefix') ?? 'api';
  app.setGlobalPrefix(apiPrefix);
  app.enableCors();

  // ── Global pipes ─────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ── Global serializer ─────────────────────────────────────────────
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));

  // ── Swagger (non-production) ──────────────────────────────────────
  if (config.get<string>('app.nodeEnv') !== 'production') {
    const docConfig = new DocumentBuilder()
      .setTitle('Job Hunting Automation API')
      .setDescription('AI-powered job scraping, resume adaptation & HR communication')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, docConfig);
    SwaggerModule.setup(`${apiPrefix}/docs`, app, document);
  }

  // ── Graceful shutdown ─────────────────────────────────────────────
  app.enableShutdownHooks();

  // ── Unhandled rejection safety net ───────────────────────────────
  const logger = app.get(Logger);
  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled promise rejection');
  });
  process.on('uncaughtException', (error) => {
    logger.error({ error }, 'Uncaught exception — exiting');
    process.exit(1);
  });

  const port = config.get<number>('app.port') ?? 3000;
  await app.listen(port);
  logger.log(`Application running on port ${port} [${config.get('app.nodeEnv')}]`);
}

bootstrap();
