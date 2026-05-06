import { Job } from 'bullmq';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Queue } from 'bullmq';
import { AiProcessor } from './ai.processor';
import { ResumeAdaptationGraph } from '../../ai/langgraph/graphs/resume-adaptation.graph';
import { CoverLetterGraph } from '../../ai/langgraph/graphs/cover-letter.graph';

describe('AiProcessor', () => {
  let processor: AiProcessor;
  let resumeAdaptationGraph: { run: jest.Mock };
  let coverLetterGraph: { run: jest.Mock };
  let aiQueue: { add: jest.Mock };
  let eventEmitter: { emit: jest.Mock };

  beforeEach(() => {
    resumeAdaptationGraph = { run: jest.fn().mockResolvedValue(undefined) };
    coverLetterGraph = { run: jest.fn().mockResolvedValue(undefined) };
    aiQueue = { add: jest.fn().mockResolvedValue(undefined) };
    eventEmitter = { emit: jest.fn() };

    processor = new AiProcessor(
      resumeAdaptationGraph as unknown as ResumeAdaptationGraph,
      coverLetterGraph as unknown as CoverLetterGraph,
      aiQueue as unknown as Queue,
      eventEmitter as unknown as EventEmitter2,
    );
  });

  it('should enqueue generate-cover-letter after running resume adaptation', async () => {
    const job = {
      name: 'adapt-resume',
      data: { applicationId: 'app-1' },
      updateProgress: jest.fn().mockResolvedValue(undefined),
    } as unknown as Job;

    await processor.process(job);

    expect(resumeAdaptationGraph.run).toHaveBeenCalledWith('app-1');
    expect(aiQueue.add).toHaveBeenCalledWith('generate-cover-letter', { applicationId: 'app-1' });
    expect(eventEmitter.emit).not.toHaveBeenCalledWith('application.ready', expect.anything());
    expect(job.updateProgress).toHaveBeenCalled();
  });

  it('should run cover letter generation and emit application.ready', async () => {
    const job = {
      name: 'generate-cover-letter',
      data: { applicationId: 'app-2' },
      updateProgress: jest.fn().mockResolvedValue(undefined),
    } as unknown as Job;

    await processor.process(job);

    expect(coverLetterGraph.run).toHaveBeenCalledWith('app-2');
    expect(eventEmitter.emit).toHaveBeenCalledWith('application.ready', { applicationId: 'app-2' });
    expect(aiQueue.add).not.toHaveBeenCalled();
    expect(job.updateProgress).toHaveBeenCalled();
  });

  it('should log failure on worker failed event', () => {
    const job = { name: 'adapt-resume', id: 'job-123' } as unknown as Job;
    const error = new Error('boom');
    const errorSpy = jest.spyOn((processor as any).logger, 'error').mockImplementation(() => undefined);

    processor.onFailed(job, error);

    expect(errorSpy).toHaveBeenCalledWith('AI job failed: adapt-resume (job-123)', error.stack);
  });
});
