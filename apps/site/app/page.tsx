import HomePage from '../components/home-page';
import { portalDestination, publishedContent } from '../lib/portal';

export default async function Home() {
  const portal = await portalDestination();
  return <HomePage content={await publishedContent(portal?.href)} />;
}
