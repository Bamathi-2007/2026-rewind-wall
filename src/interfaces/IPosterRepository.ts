import type { Poster, PosterTheme } from '../models/Poster';

export interface IPosterRepository {
  getAll(): Promise<Poster[]>;

  add(imagePath: string, theme: PosterTheme): Promise<Poster>;

  getById(id: string): Promise<Poster | null>;
}