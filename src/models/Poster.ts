export type PosterTheme =
  | 'sports'
  | 'cinema-entertainment'
  | 'world-events'
  | 'technology'
  | 'achievements'
  | 'culture-lifestyle'
  | 'gaming'
  | 'other';

export class Poster {
  public readonly id: string;
  public readonly imagePath: string;
  public readonly theme: PosterTheme;
  public readonly thumbnailPath: string;

  constructor(
    id: string,
    imagePath: string,
    theme: PosterTheme,
    thumbnailPath?: string,
  ) {
    this.id = id;
    this.imagePath = imagePath;
    this.theme = theme;
    this.thumbnailPath = thumbnailPath || imagePath;
  }
}
