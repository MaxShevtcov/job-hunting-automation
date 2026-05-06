import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';

import { validationSchema } from './config/validation.schema';
import {
  appConfig,
  databaseConfig,
  hhConfig,
  jwtConfig,
  linkedinConfig,
  openaiConfig,
  qdrantConfig,
  redisConfig,
  telegramBotConfig,
  telegramChannelsConfig,
  telegramMtprotoConfig,
  telegramOwnerConfig,
} from './config/configuration';
import { SharedModule } from './shared/shared.module';
import { JobsModule } from './jobs/jobs.module';
import { HRContactsModule } from './hr-contacts/hr-contacts.module';
import { ResumesModule } from './resumes/resumes.module';
import { ApplicationsModule } from './applications/applications.module';
import { AiModule } from './ai/ai.module';
import { QdrantModule } from './ai/rag/qdrant.module';
import { ScrapersModule } from './scrapers/scrapers.module';
import { CommunicationModule } from './communication/communication.module';
import { TelegramModule } from './telegram/telegram.module';

@Module({
  imports: [
    // ── Config ──────────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}.local`, '.env'],
      load: [
        appConfig,
        databaseConfig,
        redisConfig,
        qdrantConfig,
        openaiConfig,
        telegramBotConfig,
        telegramMtprotoConfig,
        telegramOwnerConfig,
        telegramChannelsConfig,
        linkedinConfig,
        hhConfig,
        jwtConfig,
      ],
      validationSchema,
      validationOptions: { abortEarly: true },
    }),

    // ── Database ─────────────────────────────────────────────────────
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('database.host'),
        port: config.get<number>('database.port'),
        username: config.get<string>('database.username'),
        password: config.get<string>('database.password'),
        database: config.get<string>('database.name'),
        autoLoadEntities: true,
        synchronize: false,
        migrationsRun: true,
        migrations: ['dist/database/migrations/*.js'],
        logging: config.get<string>('app.nodeEnv') === 'development' ? ['query', 'error'] : ['error'],
      }),
    }),

    // ── Queue / Cache ─────────────────────────────────────────────────
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.get<string>('redis.url') },
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 1000,
          removeOnFail: 5000,
        },
      }),
    }),

    // ── Events / Schedule ─────────────────────────────────────────────
    EventEmitterModule.forRoot({ wildcard: false, delimiter: '.' }),
    ScheduleModule.forRoot(),

    // ── Rate limiting ─────────────────────────────────────────────────
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1000, limit: 10 },
      { name: 'medium', ttl: 60_000, limit: 200 },
    ]),

    // ── Shared (logger, filter, interceptor) ──────────────────────────
    SharedModule,
    JobsModule,
    HRContactsModule,
    ResumesModule,
    ApplicationsModule,
    CommunicationModule,
    TelegramModule,
    QdrantModule,
    AiModule,
    ScrapersModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
