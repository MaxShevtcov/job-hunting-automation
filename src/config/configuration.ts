import { registerAs } from '@nestjs/config';

export const appConfig = registerAs('app', () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3000', 10),
  apiPrefix: process.env.API_PREFIX ?? 'api',
}));

export const databaseConfig = registerAs('database', () => ({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  name: process.env.DB_NAME,
}));

export const redisConfig = registerAs('redis', () => ({
  url: process.env.REDIS_URL,
}));

export const qdrantConfig = registerAs('qdrant', () => ({
  url: process.env.QDRANT_URL,
  apiKey: process.env.QDRANT_API_KEY ?? '',
}));

export const openaiConfig = registerAs('openai', () => ({
  apiKey: process.env.OPENAI_API_KEY,
  model: process.env.OPENAI_MODEL ?? 'gpt-4o',
}));

export const telegramBotConfig = registerAs('telegramBot', () => ({
  token: process.env.TELEGRAM_BOT_TOKEN,
}));

export const telegramMtprotoConfig = registerAs('telegramMtproto', () => ({
  apiId: parseInt(process.env.TELEGRAM_API_ID ?? '0', 10),
  apiHash: process.env.TELEGRAM_API_HASH,
  session: process.env.TELEGRAM_SESSION ?? '',
}));

export const telegramOwnerConfig = registerAs('telegramOwner', () => ({
  chatId: parseInt(process.env.TELEGRAM_OWNER_CHAT_ID ?? '0', 10),
}));

export const linkedinConfig = registerAs('linkedin', () => ({
  email: process.env.LINKEDIN_EMAIL ?? '',
  password: process.env.LINKEDIN_PASSWORD ?? '',
}));

export const hhConfig = registerAs('hh', () => ({
  apiBaseUrl: process.env.HH_API_BASE_URL ?? 'https://api.hh.ru',
  clientId: process.env.HH_CLIENT_ID ?? '',
  clientSecret: process.env.HH_CLIENT_SECRET ?? '',
  accessToken: process.env.HH_ACCESS_TOKEN ?? '',
}));

export const telegramChannelsConfig = registerAs('telegramChannels', () => ({
  channels: process.env.TELEGRAM_JOB_CHANNELS?.split(',').map((item) => item.trim()).filter(Boolean) ?? [],
}));

export const jwtConfig = registerAs('jwt', () => ({
  secret: process.env.JWT_SECRET,
  issuer: process.env.JWT_ISSUER ?? 'job-hunting-automation',
  audience: process.env.JWT_AUDIENCE ?? 'job-hunting-api',
}));
