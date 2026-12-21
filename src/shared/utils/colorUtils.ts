export const analyzeImageBrightness = (imageUrl: string): Promise<'light' | 'dark'> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve('dark');
        return;
      }

      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;

      for (let i = 0; i < data.length; i += 40) {
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        count += 1;
      }

      if (count === 0) {
        resolve('dark');
        return;
      }

      const avgR = Math.floor(r / count);
      const avgG = Math.floor(g / count);
      const avgB = Math.floor(b / count);
      const luminance = (0.299 * avgR + 0.587 * avgG + 0.114 * avgB) / 255;

      resolve(luminance > 0.5 ? 'light' : 'dark');
    };

    img.onerror = () => {
      resolve('dark');
    };

    img.src = imageUrl;
  });
};
