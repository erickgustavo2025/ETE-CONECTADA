import PreviewBar from '../../../../components/preview-bar';
import PreviewNotice from '../../../../components/preview-notice';
import SpacePage from '../../../../components/space-page';
import { siteEditorHref } from '../../../../lib/portal';
import { currentPreview } from '../../../../lib/preview';

type Props = { params: Promise<{ slug: string }> };

export default async function PreviewSpace({ params }: Props) {
  const { slug } = await params;
  const preview = await currentPreview();
  if (preview.status !== 'ok') return <PreviewNotice status={preview.status} />;
  return (
    <>
      <PreviewBar
        expiresAt={preview.expiresAt.toISOString()}
        editorHref={await siteEditorHref()}
      />
      <SpacePage content={preview.content} slug={slug} preview />
    </>
  );
}
