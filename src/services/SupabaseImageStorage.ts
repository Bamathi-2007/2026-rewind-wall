import type { IImageStorage } from '../interfaces/IImageStorage';
import { Poster, type PosterTheme } from '../models/Poster';

interface UploadResponse {
  message: string;
  poster: {
    id: string;
    storagePath: string;
    theme: PosterTheme;
  };
}

export class SupabaseImageStorage implements IImageStorage {
  async upload(
    file: File,
    theme: PosterTheme,
    accessToken: string,
    posterName = file.name,
    thumbnail?: File,
    onProgress?: (progress: number) => void,
  ): Promise<Poster> {
    if (!accessToken) {
      throw new Error('Please sign in with your @kpriet.ac.in Google account.');
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('theme', theme);
    formData.append('poster_name', posterName);
    if (thumbnail) {
      formData.append('thumbnail', thumbnail);
    }

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      throw new Error('Supabase configuration is missing.');
    }

    const functionUrl = `${supabaseUrl}/functions/v1/upload-poster`;

    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open('POST', functionUrl);
      request.setRequestHeader('apikey', publishableKey);
      request.setRequestHeader('Authorization', `Bearer ${accessToken}`);
      request.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      });
      request.addEventListener('load', () => {
        let data: UploadResponse | { message?: string };
        try {
          data = JSON.parse(request.responseText) as UploadResponse | { message?: string };
        } catch {
          reject(new Error('The upload server returned an invalid response.'));
          return;
        }
        if (request.status < 200 || request.status >= 300) {
          reject(new Error(data.message || 'Poster upload failed.'));
          return;
        }
        if (!('poster' in data) || !data.poster) {
          reject(new Error('Invalid response received from the server.'));
          return;
        }
        onProgress?.(100);
        resolve(new Poster(data.poster.id, data.poster.storagePath, data.poster.theme));
      });
      request.addEventListener('error', () => reject(new Error('Network error while uploading. Please try again.')));
      request.addEventListener('abort', () => reject(new Error('Upload was cancelled.')));
      request.send(formData);
    });
  }
}
