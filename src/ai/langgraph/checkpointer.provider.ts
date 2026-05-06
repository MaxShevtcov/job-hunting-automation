import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';

export const CHECKPOINTER_TOKEN = Symbol('CHECKPOINTER_TOKEN');

export const checkpointerProvider: Provider = {
  provide: CHECKPOINTER_TOKEN,
  useFactory: async (config: ConfigService) => {
    const host = config.get<string>('database.host');
    const port = config.get<number>('database.port');
    const username = config.get<string>('database.username');
    const password = config.get<string>('database.password');
    const database = config.get<string>('database.name');

    if (!host || !port || !username || !password || !database) {
      throw new Error('Database configuration is required for LangGraph checkpointing');
    }

    const connectionString = `postgresql://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
    const saver = PostgresSaver.fromConnString(connectionString);
    await saver.setup();
    return saver;
  },
  inject: [ConfigService],
};
