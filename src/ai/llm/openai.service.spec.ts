import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai';
import { OpenAIService } from './openai.service';

jest.mock('@langchain/openai', () => ({
  ChatOpenAI: jest.fn(),
  OpenAIEmbeddings: jest.fn(),
}));

describe('OpenAIService', () => {
  const chatModelMock = { call: jest.fn() };
  const embeddingsMock = { embedQuery: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    (ChatOpenAI as unknown as jest.Mock).mockImplementation(() => chatModelMock);
    (OpenAIEmbeddings as unknown as jest.Mock).mockImplementation(() => embeddingsMock);
  });

  it('should create ChatOpenAI and OpenAIEmbeddings instances with the OpenAI config', () => {
    const config = { apiKey: 'secret-key', model: 'gpt-test' } as const;
    new OpenAIService(config as any);

    expect(ChatOpenAI).toHaveBeenCalledWith({
      openAIApiKey: 'secret-key',
      modelName: 'gpt-test',
    });
    expect(OpenAIEmbeddings).toHaveBeenCalledWith({
      openAIApiKey: 'secret-key',
    });
  });

  it('should generate text using ChatOpenAI.call', async () => {
    chatModelMock.call.mockResolvedValue({ text: 'Hello from OpenAI' });
    const service = new OpenAIService({ apiKey: 'secret-key', model: 'gpt-test' } as any);

    const result = await service.generate('System prompt', 'User query');

    expect(result).toBe('Hello from OpenAI');
    expect(chatModelMock.call).toHaveBeenCalledTimes(1);
    expect(chatModelMock.call).toHaveBeenCalledWith(expect.any(Array));
    const messages = chatModelMock.call.mock.calls[0][0];
    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({ role: 'system', content: 'System prompt' });
    expect(messages[1]).toMatchObject({ role: 'user', content: 'User query' });
  });

  it('should return embeddings from OpenAIEmbeddings.embedQuery', async () => {
    embeddingsMock.embedQuery.mockResolvedValue([0.1, 0.2, 0.3]);
    const service = new OpenAIService({ apiKey: 'secret-key', model: 'gpt-test' } as any);

    const result = await service.embed('embed me');

    expect(result).toEqual([0.1, 0.2, 0.3]);
    expect(embeddingsMock.embedQuery).toHaveBeenCalledWith('embed me');
  });
});
