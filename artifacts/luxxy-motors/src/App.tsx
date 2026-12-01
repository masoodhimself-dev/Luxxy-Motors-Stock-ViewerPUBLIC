import AbazaDelivery from '@/pages/abaza-delivery';
import { AbazaCompare } from '@/components/website-templates/abaza-selection';
import { DemoNotice } from '@/components/demo-notice';
import RetiredSalesPage from '@/pages/retired-sales';
import { lazy, Suspense } from "react";
import { RouteLoading } from "@/components/route-loading";
import { useEffect, useRef, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, useAuth, useClerk } from '@clerk/react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

import { StockProvider } from '@/lib/stock-context';
import { SavedCarsProvider } from '@/lib/saved-cars-context';
import { clerkAppearance } from '@/lib/clerk-appearance';
import { Layout } from '@/components/layout';
import { useBrowserLocation } from 'wouter/use-browser-location';
import { useDealerSettings } from '@/lib/dealer-settings-context';
import { RouteScrollReset } from '@/components/route-scroll-reset';
import { clearPortalPushSubscription } from '@/lib/portal-push';
import { sharedStaffPortalPage } from '@/lib/shared-staff-portal';
import { sharedWebsiteShowcaseRoute } from '@/lib/private-website-preview';
import { SharedStaffPortal } from '@/components/portal/shared-staff-portal';
import Home from '@/pages/home';
const JoinDealership = lazy(() => import('@/pages/join'));
const Platform = lazy(() => import('@/pages/platform'));
const PlatformWebsitePreview = lazy(() => import('@/pages/platform-website-preview'));
const SharedWebsiteDesigns = lazy(() => import('@/pages/shared-website-designs'));
const CarDetail = lazy(() => import("@/pages/car-detail"));
const Saved = lazy(() => import("@/pages/saved"));
const StockAlertAction = lazy(() => import('@/pages/stock-alert-action'));
const Portal = lazy(() => import("@/pages/portal"));
const Enquire = lazy(() => import("@/pages/enquire"));
const Contact = lazy(() => import('@/pages/contact'));
const Warranty = lazy(() => import('@/pages/warranty'));
const InvoiceVerification = lazy(() => import('@/pages/invoice-verification'));
const Viewing = lazy(() => import("@/pages/viewing"));
const TestDriveDeclaration = lazy(() => import('@/pages/test-drive-declaration'));
const DeliveryEvidence = lazy(() => import('@/pages/delivery-evidence'));
const PaymentRequest = lazy(() => import('@/pages/payment-request'));
const ReservationPaymentReturn = lazy(() => import('@/pages/reservation-payment-return'));
import NotFound from '@/pages/not-found';
const StaffSignIn = lazy(() =>
  import('@/pages/staff-access').then((module) => ({
    default: module.StaffSignIn,
  })),
);
const StaffSignUp = lazy(() =>
  import('@/pages/staff-access').then((module) => ({
    default: module.StaffSignUp,
  })),
);

const queryClient = new QueryClient();

// Use the dealership’s own Clerk application; proxying is optional.
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || import.meta.env.CLERK_PUBLISHABLE_KEY;
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

// Clerk passes full paths to routerPush/routerReplace, but wouter's
// setLocation prepends the base — strip it to avoid doubling.
function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

if (!clerkPubKey && !sharedWebsiteShowcaseRoute()) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

function isBorzWorkflowDocument() {
  return typeof document !== 'undefined' && document.body.hasAttribute('data-borz-workflow');
}

// Borz links cross the server-rendered site boundary. Query changes within
// the form (such as changing the selected car) keep the existing client routing.
function useBorzWorkflowLocation(): ReturnType<typeof useBrowserLocation> {
  const [location, navigate] = useBrowserLocation();
  return [location, (to, options) => {
    const target = new URL(to, window.location.href);
    if (target.origin === window.location.origin && target.pathname === location) navigate(to, options);
    else if (options?.replace) window.location.replace(to);
    else window.location.assign(to);
  }];
}

function BorzWorkflowRoutes() {
  const { hasLoadedSettings, isLoading, isError } = useDealerSettings();
  if (!hasLoadedSettings && (isLoading || isError)) return <div className="shell borz-workflow-status">
    {isError ? <>
      <h1>Website details are temporarily unavailable</h1>
      <button type="button" className="btn" onClick={() => window.location.reload()}>Reload page</button>
    </> : <p role="status">Loading the dealership…</p>}
  </div>;

  return <>
    <DemoNotice />
    <RoutedErrorBoundary>
      <Suspense fallback={<RouteLoading />}>
        <Switch>
          <Route path="/enquire" component={Enquire} />
          <Route path="/warranty" component={Warranty} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </RoutedErrorBoundary>
  </>;
}

function Router() {
  const [location] = useLocation();
  if (isBorzWorkflowDocument()) return <BorzWorkflowRoutes />;
  if (location === '/verify-invoice' || location.startsWith('/verify-invoice/')) return <RoutedErrorBoundary><Suspense fallback={<RouteLoading/>}><InvoiceVerification/></Suspense></RoutedErrorBoundary>;
  // Platform administration has its own identity and no dealership navigation or chat.
  if (/^\/sign-in(?:\/|$)/.test(location)) return <RoutedErrorBoundary><Suspense fallback={<RouteLoading />}><StaffSignIn /></Suspense></RoutedErrorBoundary>;
  if (/^\/sign-up(?:\/|$)/.test(location)) return <RoutedErrorBoundary><Suspense fallback={<RouteLoading />}><StaffSignUp /></Suspense></RoutedErrorBoundary>;
  if (location === '/join') return <RoutedErrorBoundary><Suspense fallback={<RouteLoading />}><JoinDealership /></Suspense></RoutedErrorBoundary>;
  if (location === '/platform') return <RoutedErrorBoundary><Suspense fallback={<RouteLoading />}><Platform /></Suspense></RoutedErrorBoundary>;
  return (
    <>{!/^\/portal(?:\/|$)/.test(location) && <DemoNotice/>}<Layout>
      <RoutedErrorBoundary>
        <Suspense fallback={<RouteLoading />}>
          <Switch>
          <Route path="/"><Home key="home" /></Route>
          <Route path="/stock"><Home key="stock" browseStock /></Route>
          <Route path="/vehicle/:id" component={CarDetail} />
          <Route path="/cars/:slug" component={CarDetail} />
          <Route path="/s/:code" component={CarDetail} />
          <Route path="/saved" component={Saved} />
          <Route path="/stock-alerts/:action" component={StockAlertAction} />
          <Route path="/platform" component={Platform} />
          <Route path="/portal" component={Portal} />
          <Route path="/portal/leads/:id" component={Portal} />
          <Route path="/enquire" component={Enquire} />
          <Route path="/contact" component={Contact} />
          <Route path="/compare" component={AbazaCompare} />
          <Route path="/delivery" component={AbazaDelivery} />
            <Route path="/warranty" component={Warranty} />
          <Route path="/viewing/:token" component={Viewing} />
          <Route path="/sign/:token" component={RetiredSalesPage} />
          <Route path="/customer-details/:token" component={RetiredSalesPage} />
          {/* REQUIRED — the /*? optional wildcard is the only wouter syntax
              matching both the bare URL and Clerk's OAuth sub-paths. */}
          <Route path="/sign-in/*?" component={StaffSignIn} />
          <Route path="/sign-up/*?" component={StaffSignUp} />
          <Route component={NotFound} />
        </Switch>
        </Suspense>
      </RoutedErrorBoundary>
    </Layout></>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location} showCustomerHelp={!['/join', '/platform'].includes(location)}>{children}</ErrorBoundary>;
}

/** Clears cached portal data when the signed-in staff member changes. */
function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const cache = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      const identityChanged =
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId;
      if (identityChanged) cache.clear();
      // A fresh signed-out tab can still have an old device subscription.
      if (identityChanged || userId === null) void clearPortalPushSubscription();
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, cache]);

  return null;
}

function DealerProviders({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const standalone = /^\/sign-(?:in|up)(?:\/|$)/.test(location) || ['/join', '/platform', '/verify-invoice'].includes(location) || location.startsWith('/verify-invoice/');
  return standalone ? <>{children}</> : <StockProvider><SavedCarsProvider>{children}</SavedCarsProvider></StockProvider>;
}

function SignedInWebsitePreview({ base }: { base: string }) {
  const { isLoaded, userId } = useAuth();
  if (!isLoaded) return <RouteLoading />;
  if (!userId) return <div className="mx-auto max-w-xl px-6 py-16">
    <h1 className="text-2xl font-bold">Sign in to continue</h1>
    <a className="mt-4 inline-block underline" href="/platform">Open Platform Admin</a>
  </div>;
  return <Suspense fallback={<RouteLoading />}><PlatformWebsitePreview key={userId} base={base} /></Suspense>;
}

function ClerkProviderWithRoutes({ previewBase }: { previewBase?: string }) {
  const [, setLocation] = useLocation();
  const [location] = useLocation();
  const shared = sharedStaffPortalPage();



  if (location.startsWith('/test-drive-declaration/')) return <RoutedErrorBoundary><Suspense fallback={<RouteLoading/>}><TestDriveDeclaration/></Suspense></RoutedErrorBoundary>;
  if (location.startsWith('/delivery-evidence/')) return <RoutedErrorBoundary><Suspense fallback={<RouteLoading/>}><DeliveryEvidence/></Suspense></RoutedErrorBoundary>;
  if (location === '/reservation-payment' || location === '/reserve/payment-return') return <RoutedErrorBoundary><Suspense fallback={<RouteLoading/>}><ReservationPaymentReturn/></Suspense></RoutedErrorBoundary>;
  if (location.startsWith('/payment-request/')) return <RoutedErrorBoundary><Suspense fallback={<RouteLoading/>}><PaymentRequest/></Suspense></RoutedErrorBoundary>;

  return (
    <ClerkProvider
      publishableKey={shared?.publishableKey ?? clerkPubKey}
      proxyUrl={shared ? undefined : clerkProxyUrl}
      afterSignOutUrl={shared ? '/portal' : undefined}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: 'Sign in',
            subtitle: import.meta.env.VITE_MULTI_TENANT_ENABLED === 'true' ? 'Sign in to your staff account' : 'Staff access to the Luxxy Motors staff portal',
          },
        },
        signUp: {
          start: {
            title: 'Create your staff account',
            subtitle: import.meta.env.VITE_MULTI_TENANT_ENABLED === 'true' ? 'Sign in to your staff account' : 'Staff access to the Luxxy Motors staff portal',
          },
        },
      }}
      routerPush={(to) => {
        if (shared?.base) window.location.assign(to);
        else setLocation(stripBase(to));
      }}
      routerReplace={(to) => {
        if (shared?.base) window.location.replace(to);
        else setLocation(stripBase(to), { replace: true });
      }}
    >
      {previewBase ? <SignedInWebsitePreview base={previewBase} /> : <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          {shared && /^\/portal(?:\/|$)/.test(location)
            ? <SharedStaffPortal dealerId={shared.dealerId}>
                <DealerProviders><Router /></DealerProviders>
              </SharedStaffPortal>
            : <DealerProviders><Router /></DealerProviders>}
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>}
    </ClerkProvider>
  );
}

function App({ previewBase, showcase }: { previewBase?: string; showcase?: ReturnType<typeof sharedWebsiteShowcaseRoute> }) {
  if (showcase) return <Suspense fallback={<RouteLoading />}>
    {showcase.kind === 'design'
      ? <PlatformWebsitePreview base={showcase.base} showcaseChooser={showcase.chooser} />
      : <SharedWebsiteDesigns base={showcase.base} />}
  </Suspense>;

  return (
    <WouterRouter base={sharedStaffPortalPage()?.base || basePath} hook={isBorzWorkflowDocument() ? useBorzWorkflowLocation : undefined}>
      <RouteScrollReset />
      <ClerkProviderWithRoutes previewBase={previewBase} />
    </WouterRouter>
  );
}

export default App;
