import type { Poster} from '../models/Poster';

export interface IPosterRepository {
  getAll(): Promise<Poster[]>;

  getById(id: string): Promise<Poster | null>;
}