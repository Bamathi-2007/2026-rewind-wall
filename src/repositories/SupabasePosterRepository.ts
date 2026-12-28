import type { IPosterRepository } from '../interfaces/IPosterRepository';
import { Poster, type PosterTheme } from '../models/Poster';

interface PosterResponse {
  id: string;
  storagePath: string;
  theme: PosterTheme;
  imageUrl: string;
  thumbnailUrl?: string;
}

interface ListPostersResponse {
  released: boolean;
  publicRelease: string;
  posters: PosterResponse[];
}

async function fetchListPostersWithRetry(
  url: string,
  publishableKey: string,
  retries = 1,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: {
          apikey: publishableKey,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => window.setTimeout(resolve, 600));
      }
    }
  }
  throw lastError instanceof Error
    ? new Error('Could not connect to the memory wall. Please check your connection and try again.')
    : new Error('Could not retrieve posters.');
}

export class SupabasePosterRepository implements IPosterRepository {
  private posters: Poster[] = [];

  async getAll(): Promise<Poster[]> {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      throw new Error('Supabase configuration is missing.');
    }

    const response = await fetchListPostersWithRetry(
      `${supabaseUrl}/functions/v1/list-posters`,
      publishableKey,
    );

    let data: ListPostersResponse | { message?: string };
    try {
      data = (await response.json()) as ListPostersResponse | { message?: string };
    } catch {
      throw new Error('Invalid response from the server.');
    }

    if (!response.ok) {
      const message = 'message' in data && typeof data.message === 'string'
        ? data.message
        : 'Could not retrieve posters.';
      throw new Error(message);
    }

    if (!('released' in data) || !Array.isArray(data.posters)) {
      throw new Error('Invalid response from the server.');
    }

    if (!data.released) {
      return [];
    }

    this.posters = data.posters.map(
      (poster) =>
        new Poster(
          poster.id,
          poster.imageUrl,
          poster.theme,
          poster.thumbnailUrl ?? poster.imageUrl,
        ),
    );

    return this.posters;
  }

  async getById(id: string): Promise<Poster | null> {
    const posters = await this.getAll();
    return posters.find((poster) => poster.id === id) ?? null;
  }
}
