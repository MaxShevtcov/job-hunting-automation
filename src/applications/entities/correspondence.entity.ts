import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Application } from './application.entity';
import { CorrespondenceDirection } from '../enums/correspondence-direction.enum';
import { CorrespondencePlatform } from '../enums/correspondence-platform.enum';

@Entity('correspondence')
@Index(['applicationId'])
export class Correspondence {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  applicationId: string;

  @ManyToOne(() => Application, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'applicationId' })
  application: Application;

  @Column({ type: 'enum', enum: CorrespondenceDirection })
  direction: CorrespondenceDirection;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'enum', enum: CorrespondencePlatform, default: CorrespondencePlatform.TELEGRAM })
  platform: CorrespondencePlatform;

  @Column({ type: 'timestamptz', nullable: true })
  embeddedAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}
