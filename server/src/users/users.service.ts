import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { User, type AgeRange, type Gender } from './user.entity';

const LAST_SEEN_THROTTLE_MS = 60_000;

@Injectable()
export class UsersService implements OnApplicationBootstrap {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly config: ConfigService,
  ) {}

  findById(id: string) {
    return this.users.findOne({ where: { id } });
  }

  /** Includes the password hash, which is excluded from normal selects. */
  findByEmailWithPassword(email: string) {
    return this.users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email: email.trim().toLowerCase() })
      .getOne();
  }

  async emailExists(email: string) {
    return (await this.users.count({ where: { email: email.trim().toLowerCase() } })) > 0;
  }

  async create(input: {
    name: string;
    email: string;
    password: string;
    role?: 'user' | 'admin';
    gender?: Gender | null;
    ageRange?: AgeRange | null;
  }) {
    const user = this.users.create({
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash: await bcrypt.hash(input.password, 10),
      role: input.role ?? 'user',
      gender: input.gender ?? null,
      ageRange: input.ageRange ?? null,
      lastSeenAt: new Date(),
    });
    const saved = await this.users.save(user);
    return (await this.findById(saved.id))!;
  }

  async updateAbout(id: string, patch: { gender?: Gender; ageRange?: AgeRange }) {
    const changes: Partial<User> = {};
    if (patch.gender) changes.gender = patch.gender;
    if (patch.ageRange) changes.ageRange = patch.ageRange;
    if (Object.keys(changes).length) await this.users.update(id, changes);
    return (await this.findById(id))!;
  }

  /** Updates lastSeenAt at most once a minute (unless forced). Mutates and returns the user. */
  async touchLastSeen(user: User, force = false) {
    const now = Date.now();
    const last = user.lastSeenAt ? new Date(user.lastSeenAt).getTime() : 0;
    if (force || now - last >= LAST_SEEN_THROTTLE_MS) {
      user.lastSeenAt = new Date(now);
      await this.users.update(user.id, { lastSeenAt: user.lastSeenAt });
    }
    return user;
  }

  /** Upserts the bootstrap admin from ADMIN_EMAIL / ADMIN_PASSWORD. Never overwrites a password. */
  async onApplicationBootstrap() {
    const email = this.config.get<string>('ADMIN_EMAIL')?.trim().toLowerCase();
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!email || !password) return;
    const name = this.config.get<string>('ADMIN_NAME')?.trim() || 'Admin';
    const existing = await this.users.findOne({ where: { email } });
    if (!existing) {
      await this.create({ name, email, password, role: 'admin' });
      this.logger.log(`Created admin user ${email}`);
    } else if (existing.role !== 'admin') {
      await this.users.update(existing.id, { role: 'admin' });
      this.logger.log(`Promoted ${email} to admin`);
    }
  }
}
