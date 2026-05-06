import { Injectable } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { ApplicationsRepository } from '../applications/applications.repository';
import { CorrespondenceRepository } from '../applications/correspondence.repository';
import { CorrespondenceDirection } from '../applications/enums/correspondence-direction.enum';
import { CorrespondencePlatform } from '../applications/enums/correspondence-platform.enum';
import { CommunicationGraph } from '../ai/langgraph/graphs/communication.graph';
import { GramjsService } from './gramjs.service';
import { ApplicationStatus } from '../applications/enums/application-status.enum';

@Injectable()
export class CommunicationService {
  constructor(
    private readonly communicationGraph: CommunicationGraph,
    private readonly gramjsService: GramjsService,
    private readonly applicationsRepository: ApplicationsRepository,
    private readonly correspondenceRepository: CorrespondenceRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async initiateCommunication(applicationId: string): Promise<void> {
    const application = await this.applicationsRepository.findWithRelations(applicationId);
    if (!application) {
      throw new Error(`Application ${applicationId} not found`);
    }

    const draftResult = await this.communicationGraph.start(applicationId);
    const draft = draftResult.draft;

    await this.applicationsRepository.updateDraft(applicationId, draft);

    this.eventEmitter.emit('communication.draftReady', {
      applicationId,
      draft,
      roleName: application.job?.title ?? 'Unknown role',
      companyName: application.job?.company ?? 'Unknown company',
    });
  }

  async approveAndSend(applicationId: string, approvedText?: string): Promise<void> {
    const application = await this.applicationsRepository.findWithRelations(applicationId);
    if (!application) {
      throw new Error(`Application ${applicationId} not found`);
    }

    const hrTelegram = application.hrContact?.telegramUsername;
    if (!hrTelegram) {
      throw new Error(`HR contact for application ${applicationId} does not have a Telegram username`);
    }

    const text = approvedText?.trim() || application.messageDraft?.trim();
    if (!text) {
      throw new Error(`No approved text available for application ${applicationId}`);
    }

    await this.communicationGraph.resume(applicationId, text);
    await this.gramjsService.sendMessage(hrTelegram, text);

    await this.correspondenceRepository.create({
      applicationId,
      direction: CorrespondenceDirection.OUT,
      content: text,
      platform: CorrespondencePlatform.TELEGRAM,
    });

    await this.applicationsRepository.updateStatus(applicationId, ApplicationStatus.APPLIED);
  }

  async reject(applicationId: string): Promise<void> {
    await this.applicationsRepository.updateStatus(applicationId, ApplicationStatus.DRAFT);
  }

  @OnEvent('communication.approve')
  async handleCommunicationApprove(payload: { applicationId: string; approvedText?: string }): Promise<void> {
    try {
      await this.approveAndSend(payload.applicationId, payload.approvedText);
    } catch (error) {
      // Swallow exceptions to prevent event handler bubbling
    }
  }

  @OnEvent('communication.reject')
  async handleCommunicationReject(payload: { applicationId: string }): Promise<void> {
    try {
      await this.reject(payload.applicationId);
    } catch (error) {
      // Swallow exceptions to prevent event handler bubbling
    }
  }

  async checkInbox(): Promise<void> {
    const applications = await this.applicationsRepository.findByHrContactUsernames([]);
    const usernames = applications
      .map((application) => application.hrContact?.telegramUsername)
      .filter((username): username is string => Boolean(username))
      .map((username) => username.trim())
      .filter(Boolean);

    if (usernames.length === 0) {
      return;
    }

    const unreadMessages = await this.gramjsService.getUnreadFromUsers(usernames);
    for (const message of unreadMessages) {
      const normalizedUsername = message.username.replace(/^@/, '').toLowerCase();
      const application = applications.find(
        (item) => item.hrContact?.telegramUsername?.replace(/^@/, '').toLowerCase() === normalizedUsername,
      );

      if (!application) {
        continue;
      }

      await this.correspondenceRepository.create({
        applicationId: application.id,
        direction: CorrespondenceDirection.IN,
        content: message.text,
        platform: CorrespondencePlatform.TELEGRAM,
      });

      await this.applicationsRepository.updateStatus(application.id, ApplicationStatus.REPLIED);
    }
  }
}
