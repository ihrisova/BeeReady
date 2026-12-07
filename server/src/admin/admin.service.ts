import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BugReport, toBugDto } from '../bugs/bug-report.entity';
import { ActivityEvent } from '../events/activity-event.entity';
import { UserState } from '../state/user-state.entity';
import { toPublicUser, User } from '../users/user.entity';
import type {
  ActivityQuery,
  ListBugsQuery,
  ListUsersQuery,
  UpdateBugDto,
  UpdateUserDto,
} from './admin.dto';

type DayRow = { date: string; count: string };

const reporter = (u: User | null | undefined) =>
  u ? { id: u.id, name: u.name, email: u.email } : null;

function arrLen(v: unknown) {
  return Array.isArray(v) ? v.length : 0;
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserState) private readonly states: Repository<UserState>,
    @InjectRepository(BugReport) private readonly bugs: Repository<BugReport>,
    @InjectRepository(ActivityEvent) private readonly events: Repository<ActivityEvent>,
  ) {}

  // ---------- stats ----------

  async stats() {
    const q = <T>(sql: string, params: unknown[] = []) =>
      this.users.query(sql, params) as Promise<T[]>;
    const n = (v: unknown) => Number(v ?? 0);

    const [userRow] = await q<Record<string, string>>(`
      SELECT
        count(*) AS total,
        count(*) FILTER (WHERE role = 'admin') AS admins,
        count(*) FILTER (WHERE disabled) AS disabled,
        count(*) FILTER (WHERE created_at >= now() - interval '7 days') AS new7d,
        count(*) FILTER (WHERE last_seen_at >= now() - interval '7 days') AS active7d,
        count(*) FILTER (WHERE last_seen_at >= now() - interval '24 hours') AS active24h
      FROM users`);

    const days = `generate_series(current_date - 29, current_date, interval '1 day') AS d`;
    const signups = await q<DayRow>(`
      SELECT to_char(d, 'YYYY-MM-DD') AS date, count(u.id) AS count
      FROM ${days}
      LEFT JOIN users u ON u.created_at::date = d::date
      GROUP BY d ORDER BY d`);
    const active = await q<DayRow>(`
      SELECT to_char(d, 'YYYY-MM-DD') AS date, count(DISTINCT e.user_id) AS count
      FROM ${days}
      LEFT JOIN activity_events e ON e.created_at::date = d::date
      GROUP BY d ORDER BY d`);

    const [bugRow] = await q<Record<string, string>>(`
      SELECT
        count(*) FILTER (WHERE status = 'open') AS open,
        count(*) FILTER (WHERE status = 'in_progress') AS in_progress,
        count(*) FILTER (WHERE status = 'resolved') AS resolved,
        count(*) AS total
      FROM bug_reports`);

    const top = await q<{ type: string; count: string }>(`
      SELECT type, count(*) AS count FROM activity_events
      WHERE created_at >= now() - interval '7 days'
      GROUP BY type ORDER BY count(*) DESC, type ASC`);
    const by = (t: string) => n(top.find((r) => r.type === t)?.count);

    return {
      users: {
        total: n(userRow.total),
        admins: n(userRow.admins),
        disabled: n(userRow.disabled),
        new7d: n(userRow.new7d),
        active7d: n(userRow.active7d),
        active24h: n(userRow.active24h),
      },
      signupsByDay: signups.map((r) => ({ date: r.date, count: n(r.count) })),
      activeByDay: active.map((r) => ({ date: r.date, count: n(r.count) })),
      bugs: {
        open: n(bugRow.open),
        inProgress: n(bugRow.in_progress),
        resolved: n(bugRow.resolved),
        total: n(bugRow.total),
      },
      events: {
        routinesStarted7d: by('routine_started'),
        routinesFinished7d: by('routine_finished'),
        pipChats7d: by('pip_chat'),
      },
      topEvents7d: top.map((r) => ({ type: r.type, count: n(r.count) })),
    };
  }

  // ---------- users ----------

  async listUsers(query: ListUsersQuery) {
    const { page, pageSize, sort, order, search } = query;
    const qb = this.users.createQueryBuilder('u');
    if (search?.trim()) {
      qb.where('(u.email ILIKE :s OR u.name ILIKE :s)', { s: `%${search.trim()}%` });
    }
    const dir = order === 'asc' ? 'ASC' : 'DESC';
    qb.orderBy(`u.${sort}`, dir, dir === 'ASC' ? 'NULLS FIRST' : 'NULLS LAST')
      .addOrderBy('u.id', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    const [rows, total] = await qb.getManyAndCount();

    const ids = rows.map((u) => u.id);
    const routineCounts = new Map<string, number>();
    const bugCounts = new Map<string, number>();
    if (ids.length) {
      const r = await this.events
        .createQueryBuilder('e')
        .select('e.userId', 'userId')
        .addSelect('count(*)', 'count')
        .where('e.userId IN (:...ids)', { ids })
        .andWhere('e.type = :t', { t: 'routine_finished' })
        .groupBy('e.userId')
        .getRawMany<{ userId: string; count: string }>();
      r.forEach((x) => routineCounts.set(x.userId, Number(x.count)));
      const b = await this.bugs
        .createQueryBuilder('b')
        .select('b.userId', 'userId')
        .addSelect('count(*)', 'count')
        .where('b.userId IN (:...ids)', { ids })
        .groupBy('b.userId')
        .getRawMany<{ userId: string; count: string }>();
      b.forEach((x) => bugCounts.set(x.userId, Number(x.count)));
    }

    return {
      items: rows.map((u) => ({
        ...toPublicUser(u),
        routinesFinished: routineCounts.get(u.id) ?? 0,
        bugCount: bugCounts.get(u.id) ?? 0,
      })),
      total,
      page,
      pageSize,
    };
  }

  private async getUserOr404(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async userDetail(id: string) {
    const user = await this.getUserOr404(id);
    const [state, recent, bugs] = await Promise.all([
      this.states.findOne({ where: { userId: id } }),
      this.events.find({ where: { userId: id }, order: { createdAt: 'DESC' }, take: 30 }),
      this.bugs.find({ where: { userId: id }, order: { createdAt: 'DESC' } }),
    ]);
    const data = (state?.data ?? {}) as Record<string, unknown>;
    const profile = data.profile as Record<string, unknown> | null | undefined;
    const profileName =
      profile && typeof profile === 'object' && typeof profile.name === 'string'
        ? profile.name
        : null;

    return {
      user: toPublicUser(user),
      stateSummary: {
        hasState: !!state,
        updatedAt: state?.updatedAt ?? null,
        profileName,
        eventsCount: arrLen(data.events),
        historyCount: arrLen(data.history),
        memoriesCount: arrLen(data.memories),
      },
      recentActivity: recent.map((e) => ({
        id: e.id,
        type: e.type,
        meta: e.meta,
        createdAt: e.createdAt,
      })),
      bugs: bugs.map(toBugDto),
    };
  }

  async updateUser(actor: User, id: string, dto: UpdateUserDto) {
    const user = await this.getUserOr404(id);
    if (actor.id === id) {
      if (dto.role && dto.role !== 'admin') {
        throw new BadRequestException('You cannot remove your own admin role');
      }
      if (dto.disabled === true) throw new BadRequestException('You cannot disable yourself');
    }
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.disabled !== undefined) user.disabled = dto.disabled;
    if (dto.name !== undefined) user.name = dto.name;
    await this.users.save(user);
    return { user: toPublicUser(await this.getUserOr404(id)) };
  }

  async deleteUser(actor: User, id: string) {
    if (actor.id === id) throw new BadRequestException('You cannot delete yourself');
    const user = await this.getUserOr404(id);
    await this.users.remove(user);
  }

  // ---------- bugs ----------

  async listBugs(query: ListBugsQuery) {
    const { page, pageSize, status, severity } = query;
    const where: Record<string, string> = {};
    if (status) where.status = status;
    if (severity) where.severity = severity;
    const [rows, total] = await this.bugs.findAndCount({
      where,
      relations: { user: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return {
      items: rows.map((b) => ({ ...toBugDto(b), reporter: reporter(b.user) })),
      total,
      page,
      pageSize,
    };
  }

  async updateBug(id: string, dto: UpdateBugDto) {
    const bug = await this.bugs.findOne({ where: { id }, relations: { user: true } });
    if (!bug) throw new NotFoundException('Bug report not found');
    if (dto.status !== undefined) bug.status = dto.status;
    if (dto.adminNote !== undefined) bug.adminNote = dto.adminNote?.trim() || null;
    const saved = await this.bugs.save(bug);
    return { bug: { ...toBugDto(saved), reporter: reporter(bug.user) } };
  }

  async deleteBug(id: string) {
    const res = await this.bugs.delete({ id });
    if (!res.affected) throw new NotFoundException('Bug report not found');
  }

  // ---------- activity ----------

  async activity(query: ActivityQuery) {
    const rows = await this.events.find({
      where: query.type ? { type: query.type } : {},
      relations: { user: true },
      order: { createdAt: 'DESC' },
      take: query.limit,
    });
    return rows.map((e) => ({
      id: e.id,
      type: e.type,
      meta: e.meta,
      createdAt: e.createdAt,
      user: reporter(e.user),
    }));
  }
}

export const ADMIN_ENTITIES = [User, UserState, BugReport, ActivityEvent];
