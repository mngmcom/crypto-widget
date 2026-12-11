import { fetch as tauriFetch } from "@tauri-apps/plugin-http";

/** Minimum gap between two requests to the same host, in milliseconds. */
const HOST_SPACING_MS: Record<string, number> = {
  "api.exchange.coinbase.com": 150,
  "api.kraken.com": 1100,
  "api.coingecko.com": 13_000, // keyless: ~5 calls/min; lowered when a demo key is set
  "api.frankfurter.dev": 0,
};

const MAX_RETRIES = 3;

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
    public readonly body: string,
  ) {
    super(`HTTP ${status} for ${url}`);
    this.name = "HttpError";
  }
}

/** Per-host queue: the promise of the last scheduled request slot. */
const hostQueues = new Map<string, Promise<void>>();

export function setHostSpacing(host: string, spacingMs: number): void {
  HOST_SPACING_MS[host] = spacingMs;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Waits for the next free request slot of `host`, honouring HOST_SPACING_MS. */
function acquireSlot(host: string): Promise<void> {
  const spacing = HOST_SPACING_MS[host] ?? 250;
  const previous = hostQueues.get(host) ?? Promise.resolve();
  const slot = previous.then(() => undefined);
  // The next request may start `spacing` ms after this one started.
  hostQueues.set(
    host,
    slot.then(() => sleep(spacing)),
  );
  return slot;
}

/** GET a JSON document through the Tauri HTTP plugin (no CORS limits), rate-limited per host. */
export async function getJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const host = new URL(url).host;
  for (let attempt = 0; ; attempt++) {
    await acquireSlot(host);
    let response: Response;
    try {
      response = await tauriFetch(url, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": "crypto-widget/0.1", ...headers },
        connectTimeout: 15_000,
      });
    } catch (error) {
      if (attempt >= MAX_RETRIES) throw error;
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (response.ok) return (await response.json()) as T;

    const body = await response.text().catch(() => "");
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= MAX_RETRIES) throw new HttpError(response.status, url, body);
    const retryAfter = Number(response.headers.get("Retry-After"));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt);
  }
}
