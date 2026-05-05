---
applyTo: "src/ai/**/*.ts"
---

# LangGraph Persistence & Checkpointers

## PostgresSaver (production)
```typescript
import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';

// Create once in AiModule, share via DI
const checkpointer = PostgresSaver.fromConnString(process.env.DATABASE_URL);
await checkpointer.setup(); // creates checkpoint tables — run once at startup

const graph = myGraph.compile({ checkpointer });
```

## thread_id convention
- Every graph invocation requires `{ configurable: { thread_id } }`.
- **Always use `applicationId` as `thread_id`** so the full conversation history is checkpointed per job application.

```typescript
const result = await graph.invoke(input, {
  configurable: { thread_id: applicationId },
});
```

## Resuming from checkpoint
```typescript
// Retrieve the latest state for an application
const state = await graph.getState({ configurable: { thread_id: applicationId } });

// Resume after interrupt
await graph.invoke(new Command({ resume: userApprovedText }), {
  configurable: { thread_id: applicationId },
});
```

## Cross-thread (long-term) memory
- Dev: `InMemoryStore` — fine for local testing.
- Production: `PostgresStore` from the same checkpoint package.

```typescript
import { InMemoryStore } from '@langchain/langgraph';

const store = new InMemoryStore();
const graph = myGraph.compile({ checkpointer, store });

// Write from a node
await store.put(['user', userId, 'profile'], 'preferences', { tone: 'formal' });

// Read from a node
const prefs = await store.get(['user', userId, 'profile'], 'preferences');
```

## Setup in NestJS module
```typescript
@Module({})
export class AiModule implements OnModuleInit {
  private checkpointer: PostgresSaver;

  async onModuleInit(): Promise<void> {
    this.checkpointer = PostgresSaver.fromConnString(this.config.get('database.url'));
    await this.checkpointer.setup();
  }
}
```
