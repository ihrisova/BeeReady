import { getLang, tr } from "./i18n";

/**
 * Thin client for the NestJS backend. The browser always calls same-origin
 * `/api/*`; next.config.ts rewrites that to the backend (BACKEND_URL).
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body?: unknown,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      credentials: "same-origin",
      ...rest,
      headers: { "X-Lang": getLang(), ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, tr("Няма връзка със сървъра на BeeReady. Работи ли бекендът?", "Can't reach the BeeReady server. Is the backend running?"));
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: unknown = undefined;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const msg =
      (body && typeof body === "object" && "message" in body
        ? Array.isArray((body as { message: unknown }).message)
          ? ((body as { message: string[] }).message[0] ?? "")
          : String((body as { message: unknown }).message)
        : "") || (res.status >= 500 ? tr("Сървърът има проблем. Опитай пак след малко.", "The server has a problem. Try again in a moment.") : tr(`Заявката не успя (${res.status})`, `The request failed (${res.status})`));
    throw new ApiError(res.status, msg, body);
  }
  return body as T;
}
