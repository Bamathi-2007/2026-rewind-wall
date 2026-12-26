export interface IImageStorage {
  upload(file: File): Promise<string>;

  getPublicUrl(path: string): string;

  delete(path: string): Promise<void>;
}