import { validationSchema } from './validation.schema';

describe('config validation', () => {
  it('should require TELEGRAM_OWNER_CHAT_ID', () => {
    const env = {
      NODE_ENV: 'test',
      PORT: 3000,
      DB_HOST: 'localhost',
      DB_USERNAME: 'user',
      DB_PASSWORD: 'pass',
      DB_NAME: 'jobhunter',
      REDIS_URL: 'redis://localhost:6379',
      QDRANT_URL: 'http://localhost:6333',
      OPENAI_API_KEY: 'openai-key',
      TELEGRAM_BOT_TOKEN: 'bot-token',
      TELEGRAM_API_ID: 123,
      TELEGRAM_API_HASH: 'api-hash',
      TELEGRAM_SESSION: '',
      TELEGRAM_JOB_CHANNELS: 'channel1',
      JWT_SECRET: 'a'.repeat(32),
    };

    const { error } = validationSchema.validate(env, {
      abortEarly: false,
      allowUnknown: true,
    });

    expect(error).toBeDefined();
    expect(error?.details.some((detail) => detail.context?.key === 'TELEGRAM_OWNER_CHAT_ID')).toBe(true);
  });
});
