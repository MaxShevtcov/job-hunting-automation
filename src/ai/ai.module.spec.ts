import { AiModule, CHECKPOINTER_TOKEN } from './ai.module';

describe('AiModule', () => {
  it('should define the CHECKPOINTER_TOKEN export', () => {
    expect(CHECKPOINTER_TOKEN).toBeDefined();
  });

  it('should import AiModule without error', () => {
    expect(AiModule).toBeDefined();
  });
});
