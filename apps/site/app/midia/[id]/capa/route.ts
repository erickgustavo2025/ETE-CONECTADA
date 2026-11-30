import { mediaFile } from '../../../../lib/media';

// Arquivo da biblioteca (EC-142) servido pela origem do site.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return mediaFile(request, (await params).id, true);
}
