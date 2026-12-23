import sharp from 'sharp';
import { RequestError } from './request-error';
import type { ImageMime } from './media-input';

const MAX_PIXELS = 40_000_000;
const MAX_BYTES = 2 * 1024 * 1024;

// Regrava a imagem só com os pontos. Foto de celular pode trazer localização,
// data e modelo do aparelho; nada disso deve ser guardado nem publicado.
// A rotação anotada pela câmera é aplicada antes, para a foto não ficar deitada.
export async function cleanImage(bytes: Buffer, mime: ImageMime) {
  try {
    const image = sharp(bytes, {
      limitInputPixels: MAX_PIXELS,
      failOn: 'error',
    }).rotate();
    const { data, info } = await (
      mime === 'image/png'
        ? image.png({ compressionLevel: 9 })
        : mime === 'image/webp'
          ? image.webp({ quality: 88 })
          : image.jpeg({ quality: 88 })
    ).toBuffer({ resolveWithObject: true });
    if (data.length <= MAX_BYTES)
      return { bytes: data, width: info.width, height: info.height };
  } catch {
    // Arquivo com cara de imagem que não abre: mesma orientação dos demais.
  }
  throw new RequestError(
    'Não foi possível usar esta imagem. Escolha outra JPG, PNG ou WebP de até 2 MB.',
    422,
  );
}
