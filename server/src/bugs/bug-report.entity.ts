import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

export const BUG_SEVERITIES = ['low', 'medium', 'high'] as const;
export type BugSeverity = (typeof BUG_SEVERITIES)[number];
export const BUG_STATUSES = ['open', 'in_progress', 'resolved', 'wont_fix'] as const;
export type BugStatus = (typeof BUG_STATUSES)[number];

@Entity('bug_reports')
export class BugReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ length: 140 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: 'medium' })
  severity: BugSeverity;

  @Column({ type: 'varchar', length: 16, default: 'open' })
  status: BugStatus;

  @Column({ type: 'varchar', length: 500, default: '' })
  page: string;

  @Column({ name: 'user_agent', type: 'varchar', length: 500, default: '' })
  userAgent: string;

  @Column({ name: 'admin_note', type: 'text', nullable: true })
  adminNote: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

export function toBugDto(b: BugReport) {
  return {
    id: b.id,
    userId: b.userId,
    title: b.title,
    description: b.description,
    severity: b.severity,
    status: b.status,
    page: b.page,
    userAgent: b.userAgent,
    adminNote: b.adminNote,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}
