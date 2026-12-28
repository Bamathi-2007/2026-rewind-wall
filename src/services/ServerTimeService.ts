export const SERVER_RESYNC_INTERVAL_MS = 60_000;
export const SERVER_RETRY_INTERVAL_MS = 5_000;

export interface ServerTimeResponse {
  serverTimeMs: number;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ServerTimeClockOptions {
  endpointUrl: string;
  publishableKey: string;
  fetchFn?: FetchLike;
  perfNowFn?: () => number;
}

export class ServerTimeClock {
  private readonly endpointUrl: string;
  private readonly publishableKey: string;
  private readonly fetchFn: FetchLike;
  private readonly perfNowFn: () => number;

  private offsetMs: number | null = null;
  private lastError: string | null = null;
  private inFlightSync: Promise<boolean> | null = null;

  constructor(options: ServerTimeClockOptions) {
    this.endpointUrl = options.endpointUrl;
    this.publishableKey = options.publishableKey;
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
    this.perfNowFn = options.perfNowFn ?? (() => performance.now());
  }

  isSynced(): boolean {
    return this.offsetMs !== null;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  getNowMs(): number | null {
    if (this.offsetMs === null) return null;
    return Math.round(this.offsetMs + this.perfNowFn());
  }

  getNow(): Date | null {
    const ms = this.getNowMs();
    return ms === null ? null : new Date(ms);
  }

  async sync(): Promise<boolean> {
    if (this.inFlightSync) {
      return this.inFlightSync;
    }

    this.inFlightSync = this.performSync().finally(() => {
      this.inFlightSync = null;
    });

    return this.inFlightSync;
  }

  private async performSync(): Promise<boolean> {
    if (!this.endpointUrl || !this.publishableKey) {
      this.lastError = 'Supabase configuration is missing.';
      return false;
    }

    try {
      const t0 = this.perfNowFn();
      const response = await this.fetchFn(this.endpointUrl, {
        method: 'POST',
        headers: {
          apikey: this.publishableKey,
          'Content-Type': 'application/json',
        },
        body: '{}',
        cache: 'no-store',
      });
      const t1 = this.perfNowFn();

      if (!response.ok) {
        this.lastError = `Server time request failed (${response.status}).`;
        return false;
      }

      const data = (await response.json()) as Partial<ServerTimeResponse>;
      if (typeof data.serverTimeMs !== 'number' || !Number.isFinite(data.serverTimeMs)) {
        this.lastError = 'Invalid server time response.';
        return false;
      }

      const roundTripMs = Math.max(0, t1 - t0);
      const estimatedServerAtT1 = data.serverTimeMs + roundTripMs / 2;
      this.offsetMs = estimatedServerAtT1 - t1;
      this.lastError = null;
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Could not synchronize with server time.';
      return false;
    }
  }
}

let sharedClock: ServerTimeClock | null = null;

export function getSharedServerTimeClock(): ServerTimeClock {
  if (!sharedClock) {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? '';
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
    sharedClock = new ServerTimeClock({
      endpointUrl: supabaseUrl ? `${supabaseUrl}/functions/v1/get-server-time` : '',
      publishableKey,
    });
  }
  return sharedClock;
}
