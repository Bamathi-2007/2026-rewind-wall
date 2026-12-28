import type { Poster, PosterTheme } from '../models/Poster';

export interface IImageStorage {
  upload(
    file: File,
    theme: PosterTheme,
    accessToken: string,
    posterName?: string,
    thumbnail?: File,
    onProgress?: (progress: number) => void,
  ): Promise<Poster>;
}
