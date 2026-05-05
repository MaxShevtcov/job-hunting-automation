---
applyTo: "src/ai/**/*.ts"
---

# LangGraph Human-in-the-Loop

## Pausing with interrupt()
```typescript
import { interrupt } from '@langchain/langgraph';

async function generateMessageNode(state: typeof CommState.State): Promise<Partial<typeof CommState.State>> {
  try {
    const draft = await llm.invoke(buildDraftPrompt(state));
    // Pause the graph — surfaced as a checkpoint value
    const approved: string = interrupt({ draft: draft.content });
    return { finalMessage: approved };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
```

## Resuming after human approval
```typescript
import { Command } from '@langchain/langgraph';

// Called when user approves via Telegram
await graph.invoke(
  new Command({ resume: userApprovedText }),
  { configurable: { thread_id: applicationId } },
);
```

## Detecting the interrupted state
```typescript
const snapshot = await graph.getState({ configurable: { thread_id: applicationId } });

if (snapshot.next.length > 0) {
  // Graph is paused — snapshot.tasks[0].interrupts contains the interrupt value
  const { draft } = snapshot.tasks[0].interrupts[0].value as { draft: string };
  // Send draft to Telegram for approval
}
```

## CommunicationGraph workflow
```
CommunicationGraph
  ├─ generateMessage  → interrupt() → surfaced to Telegram bot
  ├─ [user approves via /approve command]
  ├─ Resume with Command({ resume: approvedText })
  └─ sendMessage  → gramjs.sendMessage(hrContact, finalMessage)
```

## Multi-turn review loop
```typescript
// Repeat interrupt if user requests edits
const reviewed: string = interrupt({ draft, requestEdit: state.editRequested });
if (state.editRequested) {
  const revised = await llm.invoke(buildRevisionPrompt(state, reviewed));
  return { resumeDraft: revised.content as string };
}
```

## Best practices
- Store `applicationId` → `thread_id` mapping in the database so the Telegram bot can resume the correct graph.
- Always validate that the resuming user is the owner of the application before calling `graph.invoke(Command.RESUME(...))`.
- Set a timeout on interrupted graphs (e.g., 24 h) — abandon and mark application as `DRAFT` if not approved.
