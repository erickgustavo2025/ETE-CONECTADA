'use client';

// Fotos de celular costumam passar de 2 MB: o navegador reduz antes de enviar.
// Usado pela imagem das turmas e pela biblioteca do site (EC-142).
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SIDE = 1600;

export async function prepareImage(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Não foi possível abrir esta imagem. Escolha outra.');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85),
  );
  if (!blob || blob.size > MAX_BYTES)
    throw new Error('A imagem continua grande demais. Escolha outra.');
  return blob;
}

export async function toBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
