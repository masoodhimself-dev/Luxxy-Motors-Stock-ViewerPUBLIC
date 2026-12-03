import { useEffect, useState } from 'react';
import { isVehiclePagePath } from '@workspace/vehicle-meta';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDealerSettings } from '@/lib/dealer-settings-context';
import { websitePreviewBase } from '@/lib/private-website-preview';
import { StockProvider, useStock } from '@/lib/stock-context';
import { PartExchangeForm } from './part-exchange-form';

function readValuationLink() {
  const url = new URL(window.location.href);
  const previous = document.referrer ? new URL(document.referrer) : null;
  const registration = url.searchParams.get('reg') ?? '';
  // Only an explicit submit from a Borz entry form starts a provider request.
  const findOnArrival = url.searchParams.get('lookup') === '1' && previous?.origin === url.origin &&
    (previous.pathname === '/' || previous.pathname === '/index.html' || isVehiclePagePath(previous.pathname)) &&
    (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'navigate';
  return { registration, findOnArrival, target: url.searchParams.get('vehicleId') };
}

function Valuation({ readOnly }: { readOnly: boolean }) {
  const { settings, publicEnquiriesEnabled, hasLoadedSettings, isLoading, isError } = useDealerSettings();
  const { stock, isLoading: stockLoading, error, retryStock } = useStock();
  const [{ registration, findOnArrival, target }] = useState(readValuationLink);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('lookup')) return;
    url.searchParams.delete('lookup');
    window.history.replaceState(window.history.state, '', url);
  }, []);
  if (isLoading || (target && stockLoading && !stock)) {
    return <p role="status">Loading the valuation form…</p>;
  }
  if (isError || !hasLoadedSettings || !publicEnquiriesEnabled || !settings.partExchange?.enabled) {
    return <p role="status">Online valuations are currently unavailable. <a href={websitePreviewBase() + '/contact'}>Contact the showroom</a> to discuss your car.</p>;
  }
  if (target && error && !stock) {
    return <p role="alert">We couldn’t load your selected car. <button type="button" className="underline" onClick={retryStock}>Try again</button></p>;
  }
  const cars = stock?.cars ?? [];
  const vehicle = cars.find(car => car.id === target && !['sold', 'archived', 'hidden'].includes(String(car.inventoryStatus)));
  return <>
    {target && !vehicle && <p role="status">That stock car is unavailable. You can still ask for a valuation or choose another car.</p>}
    <PartExchangeForm key={vehicle?.id || 'general'} vehicle={vehicle} stockCars={cars}
      borz initialRegistration={registration} findOnArrival={findOnArrival} readOnly={readOnly} />
  </>;
}

export default function BorzValuation({ readOnly }: { readOnly: boolean }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}><StockProvider>
    <Valuation readOnly={readOnly} />
  </StockProvider></QueryClientProvider>;
}
