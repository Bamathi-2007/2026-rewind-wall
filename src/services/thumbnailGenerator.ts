export const THUMBNAIL_WIDTH = 336;
export const THUMBNAIL_HEIGHT = 420;
export const THUMBNAIL_TARGET_BYTES = 45 * 1024;
export const THUMBNAIL_MAX_BYTES = 200 * 1024;
export const THUMBNAIL_MIME_TYPE = 'image/webp';

const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.52, 0.42] as const;

export function getThumbnailPath(originalStoragePath: string): string {
  const filename = originalStoragePath.split('/').pop() ?? originalStoragePath;
  const stem = filename.replace(/\.[^.]+$/, '');
  return `thumbs/${stem}.webp`;
}

export function isValidThumbnailFile(size: number, mimeType: string): boolean {
  return mimeType === THUMBNAIL_MIME_TYPE && size > 0 && size <= THUMBNAIL_MAX_BYTES;
}

export function shouldFetchWallForPhaseTransition(previousPhase: string, nextPhase: string): boolean {
  const prevReadable = previousPhase !== 'countdown';
  const nextReadable = nextPhase !== 'countdown';
  if (!nextReadable) return false;
  if (!prevReadable && nextReadable) return true;
  if (previousPhase === 'upload-open' && nextPhase === 'preparation') return false;
  if (previousPhase === 'celebration' && nextPhase === 'public-wall') return false;
  return previousPhase !== nextPhase;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not encode WebP thumbnail.'));
          return;
        }
        resolve(blob);
      },
      THUMBNAIL_MIME_TYPE,
      quality,
    );
  });
}

export async function generateWebpThumbnail(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = THUMBNAIL_WIDTH;
    canvas.height = THUMBNAIL_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize thumbnail canvas.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);

    let bestBlob: Blob | null = null;
    for (const quality of QUALITY_STEPS) {
      const blob = await canvasToBlob(canvas, quality);
      if (blob.type !== THUMBNAIL_MIME_TYPE) {
        throw new Error('Browser does not support WebP thumbnail encoding.');
      }
      bestBlob = blob;
      if (blob.size <= THUMBNAIL_TARGET_BYTES) {
        break;
      }
    }

    if (!bestBlob || !isValidThumbnailFile(bestBlob.size, bestBlob.type)) {
      throw new Error('Generated thumbnail failed size or format validation.');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'poster';
    return new File([bestBlob], `${baseName}.webp`, { type: THUMBNAIL_MIME_TYPE });
  } finally {
    bitmap.close();
  }
}
