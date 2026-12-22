export interface CompressedImageItem {
  id: string;
  dataUrl: string;
  mimeType: string;
  name: string;
}

/**
 * Compresses an image client-side using an offscreen HTMLCanvasElement.
 * Max width: 1024px (proportional height), 80% JPEG quality.
 */
export function compressImageFile(
  file: File,
  maxWidth = 1024,
  quality = 0.8
): Promise<CompressedImageItem> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const origWidth = img.naturalWidth || img.width;
        const origHeight = img.naturalHeight || img.height;
        let targetWidth = origWidth;
        let targetHeight = origHeight;

        if (origWidth > maxWidth) {
          const ratio = maxWidth / origWidth;
          targetWidth = maxWidth;
          targetHeight = Math.round(origHeight * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas 2D context not available');
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        ctx.clearRect(0, 0, targetWidth, targetHeight);
        canvas.width = 0;
        canvas.height = 0;
        img.src = '';

        resolve({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
          mimeType: 'image/jpeg',
          name: file.name.replace(/\.[^/.]+$/, '') + '.jpg',
        });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      img.src = '';
      reject(new Error('Görsel okunamadı'));
    };
    img.src = objectUrl;
  });
}
