/** Error from a third-party API, carrying a human-readable message safe to show admins. */
export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

/** Pulls the most useful message out of a failed upstream response body. */
export async function upstreamMessage(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  try {
    const j = JSON.parse(text) as Record<string, unknown>;
    const err = j.error as Record<string, unknown> | string | undefined;
    const detail = j.detail as Record<string, unknown> | string | undefined;
    const msg =
      (typeof err === 'object' && err && typeof err.message === 'string' && err.message) ||
      (typeof err === 'string' && err) ||
      (typeof detail === 'object' && detail && typeof detail.message === 'string' && detail.message) ||
      (typeof detail === 'string' && detail) ||
      (typeof j.message === 'string' && j.message) ||
      '';
    if (msg) return msg.slice(0, 500);
  } catch {
    // not JSON
  }
  return (text.trim() || `HTTP ${res.status}`).slice(0, 500);
}
