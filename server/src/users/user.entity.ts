import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type UserRole = 'user' | 'admin';
export const GENDERS = ['woman', 'man', 'nonbinary', 'unspecified'] as const;
export type Gender = (typeof GENDERS)[number];
export const AGE_RANGES = ['under18', '18-24', '25-34', '35-44', '45-54', '55+'] as const;
export type AgeRange = (typeof AGE_RANGES)[number];

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column()
  name: string;

  @Column({ name: 'password_hash', select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 16, default: 'user' })
  role: UserRole;

  @Column({ default: false })
  disabled: boolean;

  /** Optional, self-described. Used only to tailor onboarding questions and the default theme. */
  @Column({ type: 'varchar', length: 16, nullable: true })
  gender: Gender | null;

  @Column({ name: 'age_range', type: 'varchar', length: 8, nullable: true })
  ageRange: AgeRange | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  disabled: boolean;
  gender: Gender | null;
  ageRange: AgeRange | null;
  createdAt: Date;
  lastSeenAt: Date | null;
}

export function toPublicUser(u: User): PublicUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    disabled: u.disabled,
    gender: u.gender ?? null,
    ageRange: u.ageRange ?? null,
    createdAt: u.createdAt,
    lastSeenAt: u.lastSeenAt ?? null,
  };
}
