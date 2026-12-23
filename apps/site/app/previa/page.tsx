import HomePage from '../../components/home-page';
import PreviewBar from '../../components/preview-bar';
import PreviewNotice from '../../components/preview-notice';
import { siteEditorHref } from '../../lib/portal';
import { currentPreview } from '../../lib/preview';

export default async function PreviewHome() {
  const preview = await currentPreview();
  if (preview.status !== 'ok') return <PreviewNotice status={preview.status} />;
  return (
    <>
      <PreviewBar
        expiresAt={preview.expiresAt.toISOString()}
        editorHref={await siteEditorHref()}
      />
      <HomePage content={preview.content} preview />
    </>
  );
}
