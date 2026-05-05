---
applyTo: "src/ai/**/*.ts"
---

# LangGraph Fundamentals

## Framework choice
- Use **LangGraph** (`@langchain/langgraph`) for all stateful multi-step agent graphs.
- Use plain LangChain (`langchain`, `@langchain/core`) only for simple one-shot chains or utilities.

## State definition
```typescript
import { Annotation, StateGraph } from '@langchain/langgraph';

const State = Annotation.Root({
  jobDescription: Annotation<string>(),
  resumeDraft: Annotation<string>(),
  messages: Annotation<string[]>({ reducer: (a, b) => [...a, ...b] }),
  error: Annotation<string | null>(),
});
```

## Node signature — pure async functions
```typescript
async function analyzeJobNode(state: typeof State.State): Promise<Partial<typeof State.State>> {
  try {
    const analysis = await llm.invoke(buildPrompt(state.jobDescription));
    return { messages: [analysis.content as string] };
  } catch (err) {
    // Nodes NEVER throw — always return error state
    return { error: `analyzeJob failed: ${(err as Error).message}` };
  }
}
```

## Routing with Command
```typescript
import { Command } from '@langchain/langgraph';

async function routerNode(state: typeof State.State): Promise<Command> {
  const next = state.error ? 'handleError' : 'adaptResume';
  return new Command({ goto: next });
}
```

## Graph compilation
```typescript
const graph = new StateGraph(State)
  .addNode('analyzeJob', analyzeJobNode)
  .addNode('adaptResume', adaptResumeNode)
  .addEdge('__start__', 'analyzeJob')
  .addEdge('analyzeJob', 'adaptResume')
  .addEdge('adaptResume', '__end__')
  .compile({ checkpointer });
```

## Streaming — preferred over invoke for long tasks
```typescript
const stream = await graph.stream(input, { configurable: { thread_id: applicationId } });
for await (const chunk of stream) {
  this.logger.debug({ chunk }, 'Graph step');
}
```

## Error contract
- **Nodes must never throw.** Catch all errors and return `{ error: message }`.
- Add `RetryPolicy` on nodes for transient LLM failures.
- Check `state.error` at the start of each node and skip work if set.
