import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Job } from '../../jobs/entities/job.entity';
import { HRContact } from '../../hr-contacts/entities/hr-contact.entity';
import { Resume } from '../../resumes/entities/resume.entity';
import { Correspondence } from './correspondence.entity';
import { ApplicationStatus } from '../enums/application-status.enum';

@Entity('applications')
@Index(['jobId'])
@Index(['status'])
export class Application {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  jobId: string;

  @ManyToOne(() => Job, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'jobId' })
  job: Job;

  @Column({ nullable: true })
  hrContactId: string;

  @ManyToOne(() => HRContact, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'hrContactId' })
  hrContact: HRContact;

  @Column({ nullable: true })
  resumeId: string;

  @ManyToOne(() => Resume, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'resumeId' })
  resume: Resume;

  @Column({ type: 'text', nullable: true })
  coverLetter: string;

  @Column({ type: 'text', nullable: true })
  messageDraft: string;

  @Column({ type: 'enum', enum: ApplicationStatus, default: ApplicationStatus.DRAFT })
  status: ApplicationStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Correspondence, (correspondence) => correspondence.application, { cascade: ['insert'] })
  correspondence: Correspondence[];
}
