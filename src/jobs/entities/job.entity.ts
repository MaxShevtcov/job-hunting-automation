import { Column, CreateDateColumn, Entity, Index, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { JobSource } from '../enums/job-source.enum';
import { JobStatus } from '../enums/job-status.enum';
import { HRContact } from '../../hr-contacts/entities/hr-contact.entity';

@Entity('jobs')
@Index(['source', 'sourceId'], { unique: true })
@Index(['status'])
export class Job {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: JobSource })
  source: JobSource;

  @Column({ nullable: true })
  sourceId: string;

  @Column({ unique: true })
  url: string;

  @Column()
  title: string;

  @Column()
  company: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  requirements: string;

  @Column({ nullable: true })
  salary: string;

  @Column({ type: 'enum', enum: JobStatus, default: JobStatus.NEW })
  status: JobStatus;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  scrapedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => HRContact, (contact) => contact.job, { cascade: false })
  hrContacts: HRContact[];
}
