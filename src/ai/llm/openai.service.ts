import { Inject, Injectable } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai';
import { openaiConfig } from '../../config/configuration';

@Injectable()
export class OpenAIService {
  private readonly chatModel: ChatOpenAI;
  private readonly embeddings: OpenAIEmbeddings;

  constructor(
    @Inject(openaiConfig.KEY)
    private readonly config: ConfigType<typeof openaiConfig>,
  ) {
    this.chatModel = new ChatOpenAI({
      openAIApiKey: config.apiKey,
      modelName: config.model,
    });
    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: config.apiKey,
    });
  }

  async generate(systemPrompt: string, userContent: string): Promise<string> {
    const response = await this.chatModel.call([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ]);

    return typeof response.text === 'string' ? response.text : '';
  }

  async embed(text: string): Promise<number[]> {
    return this.embeddings.embedQuery(text);
  }

  getEmbeddings() {
    return this.embeddings;
  }
}
