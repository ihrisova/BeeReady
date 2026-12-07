import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Non-secret, admin-editable runtime settings. Secrets stay in env vars only. */
@Entity('app_settings')
export class AppSetting {
  @PrimaryColumn({ type: 'varchar', length: 100 })
  key: string;

  @Column({ type: 'jsonb' })
  value: unknown;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
