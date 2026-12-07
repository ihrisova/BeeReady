import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { BUG_SEVERITIES, BUG_STATUSES } from '../bugs/bug-report.entity';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class PageQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}

export class ListUsersQuery extends PageQuery {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(['createdAt', 'lastSeenAt', 'name'])
  sort: 'createdAt' | 'lastSeenAt' | 'name' = 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}

export class UpdateUserDto {
  @IsOptional()
  @IsIn(['user', 'admin'])
  role?: 'user' | 'admin';

  @IsOptional()
  @IsBoolean()
  disabled?: boolean;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @MinLength(1)
  @MaxLength(80)
  name?: string;
}

export class ListBugsQuery extends PageQuery {
  @IsOptional()
  @IsIn([...BUG_STATUSES])
  status?: (typeof BUG_STATUSES)[number];

  @IsOptional()
  @IsIn([...BUG_SEVERITIES])
  severity?: (typeof BUG_SEVERITIES)[number];
}

export class UpdateBugDto {
  @IsOptional()
  @IsIn([...BUG_STATUSES])
  status?: (typeof BUG_STATUSES)[number];

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(5000)
  adminNote?: string | null;
}

export class ActivityQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit = 50;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  type?: string;
}
