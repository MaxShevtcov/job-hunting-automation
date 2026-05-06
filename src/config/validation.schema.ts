import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),
  API_PREFIX: Joi.string().default('api'),

  // Database
  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),

  // Redis
  REDIS_URL: Joi.string().uri().required(),

  // Qdrant
  QDRANT_URL: Joi.string().uri().required(),
  QDRANT_API_KEY: Joi.string().allow('').optional(),

  // OpenAI
  OPENAI_API_KEY: Joi.string().required(),
  OPENAI_MODEL: Joi.string().default('gpt-4o'),

  // Telegram Bot
  TELEGRAM_BOT_TOKEN: Joi.string().required(),
  TELEGRAM_OWNER_CHAT_ID: Joi.number().required(),

  // Telegram MTProto (gramjs)
  TELEGRAM_API_ID: Joi.number().required(),
  TELEGRAM_API_HASH: Joi.string().required(),
  TELEGRAM_SESSION: Joi.string().allow('').optional(),
  TELEGRAM_JOB_CHANNELS: Joi.string().required(),

  // LinkedIn scraper (optional for initial run)
  LINKEDIN_EMAIL: Joi.string().email().optional(),
  LINKEDIN_PASSWORD: Joi.string().optional(),

  // hh.ru
  HH_API_BASE_URL: Joi.string().uri().default('https://api.hh.ru'),
  HH_CLIENT_ID: Joi.string().optional(),
  HH_CLIENT_SECRET: Joi.string().optional(),
  HH_ACCESS_TOKEN: Joi.string().optional(),

  // JWT
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_ISSUER: Joi.string().default('job-hunting-automation'),
  JWT_AUDIENCE: Joi.string().default('job-hunting-api'),
});
