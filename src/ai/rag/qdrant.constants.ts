export const QDRANT_COLLECTIONS = {
  resumes: 'resumes',
  jobs: 'jobs',
  correspondence: 'correspondence',
} as const;

export type QdrantCollection = (typeof QDRANT_COLLECTIONS)[keyof typeof QDRANT_COLLECTIONS];

export const EMBEDDING_DIMENSIONS = 1536;
