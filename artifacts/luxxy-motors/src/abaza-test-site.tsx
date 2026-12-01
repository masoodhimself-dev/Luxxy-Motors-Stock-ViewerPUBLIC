import { createRoot } from 'react-dom/client';
import { setBaseUrl } from '@workspace/api-client-react';
import { ErrorBoundary } from './components/error-boundary';
import PlatformWebsitePreview from './pages/platform-website-preview';
import './index.css';

setBaseUrl('/showroom');
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary><PlatformWebsitePreview base="/showroom" /></ErrorBoundary>,
);
