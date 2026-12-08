import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** The app language the client is using. Bulgarian is the default. */
export type AppLang = 'bg' | 'en';

/** Reads the `X-Lang` header the web app sends with every request. */
export function langOf(req: Request): AppLang {
  const h = req.headers['x-lang'];
  return (Array.isArray(h) ? h[0] : h) === 'en' ? 'en' : 'bg';
}

/** Route parameter: `@Lang() lang: AppLang`. */
export const Lang = createParamDecorator((_: unknown, ctx: ExecutionContext): AppLang =>
  langOf(ctx.switchToHttp().getRequest<Request>()),
);

/** Pick the message for the language. */
export function tl(lang: AppLang, bg: string, en: string): string {
  return lang === 'en' ? en : bg;
}

/** The language name for model prompts. */
export function langName(lang: AppLang): string {
  return lang === 'en' ? 'English' : 'Bulgarian (Cyrillic)';
}
