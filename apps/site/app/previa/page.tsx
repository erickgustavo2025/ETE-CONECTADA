import HomePage from '../../components/home-page';
import PreviewBar from '../../components/preview-bar';
import PreviewNotice from '../../components/preview-notice';
import { currentPreview } from '../../lib/preview';

export default async function PreviewHome() {
  const preview = await currentPreview();
  if (preview.status !== 'ok') return <PreviewNotice status={preview.status} />;
  return (
    <>
      <PreviewBar expiresAt={preview.expiresAt.toISOString()} />
      <HomePage content={preview.content} preview />
    </>
  );
}
