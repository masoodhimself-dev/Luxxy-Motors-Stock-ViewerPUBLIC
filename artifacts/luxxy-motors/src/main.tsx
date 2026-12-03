import { captureInvitationToken } from '@/lib/account-invitation-token';
import { captureStockAlertToken } from '@/lib/stock-alert-token';
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { setBaseUrl } from '@workspace/api-client-react';

import { ErrorBoundary } from '@/components/error-boundary';
import { sharedWebsiteShowcaseRoute, websitePreviewBase } from '@/lib/private-website-preview';
import { sharedStaffPortalPage } from '@/lib/shared-staff-portal';

import './index.css';

const valuation = document.querySelector<HTMLElement>('[data-borz-valuation]');
const App = lazy(() => import('./App'));
const BorzValuation = lazy(() => import('@/components/borz-valuation'));
const previewBase = websitePreviewBase();
const showcase = sharedWebsiteShowcaseRoute();
setBaseUrl(previewBase || sharedStaffPortalPage()?.base || null);
if (!previewBase && !showcase) {
  captureInvitationToken();
  captureStockAlertToken();
}

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <Suspense fallback={<p role="status">Loading…</p>}>
      {valuation
        ? <BorzValuation readOnly={valuation.dataset.borzValuation !== 'live'} />
        : <App previewBase={previewBase} showcase={showcase} />}
    </Suspense>
  </ErrorBoundary>,
);
