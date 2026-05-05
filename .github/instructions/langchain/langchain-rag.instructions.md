---
applyTo: "src/ai/rag/**/*.ts,src/ai/**/*.ts"
---

# LangChain RAG Pipeline Rules

## Qdrant vector store
```typescript
import { QdrantVectorStore } from '@langchain/qdrant';
import { OpenAIEmbeddings } from '@langchain/openai';

const embeddings = new OpenAIEmbeddings({ model: 'text-embedding-3-small' });

const store = await QdrantVectorStore.fromExistingCollection(embeddings, {
  url: process.env.QDRANT_URL,
  collectionName: 'jobs', // 'resumes' | 'jobs' | 'correspondence'
});
```

## Collections convention

| Collection | Content | Embedding model |
|---|---|---|
| `resumes` | Chunked resume versions | `text-embedding-3-small` |
| `jobs` | Job descriptions | `text-embedding-3-small` |
| `correspondence` | Past HR messages (in + out) | `text-embedding-3-small` |

## Upsert documents
```typescript
import { Document } from '@langchain/core/documents';

const docs = [
  new Document({
    pageContent: chunkText,
    metadata: { resumeId, version, chunkIndex },
  }),
];
await store.addDocuments(docs, { ids: [uuidv4()] });
```

## Similarity search in LangGraph nodes
```typescript
async function retrieveContextNode(state: typeof RagState.State): Promise<Partial<typeof RagState.State>> {
  try {
    const docs = await vectorStore.similaritySearch(state.jobDescription, 5);
    return { retrievedContext: docs.map((d) => d.pageContent).join('\n\n') };
  } catch (err) {
    return { error: (err as Error).message };
  }
}
```

## Text splitting
```typescript
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 500,
  chunkOverlap: 50,
});
const chunks = await splitter.createDocuments([rawText]);
```

## Creating a collection (one-time setup)
```typescript
// QdrantClient from '@qdrant/js-client-rest'
await qdrantClient.createCollection('resumes', {
  vectors: { size: 1536, distance: 'Cosine' }, // text-embedding-3-small = 1536 dims
});
```

## Never hardcode collection names
- Define collection names as constants in `src/ai/rag/qdrant.constants.ts`.
```typescript
export const QDRANT_COLLECTIONS = {
  resumes: 'resumes',
  jobs: 'jobs',
  correspondence: 'correspondence',
} as const;
```
