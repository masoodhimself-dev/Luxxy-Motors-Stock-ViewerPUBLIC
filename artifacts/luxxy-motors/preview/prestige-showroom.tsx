import { createRoot } from 'react-dom/client';
import { setBaseUrl } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { privateWebsitePreviewBase } from '@/lib/private-website-preview';
import PlatformWebsitePreview from '@/pages/platform-website-preview';
import '@/index.css';

const base = privateWebsitePreviewBase();
setBaseUrl(base);
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary><PlatformWebsitePreview base={base} /></ErrorBoundary>,
);
