import { useState } from 'react';
import type { Car } from '@/lib/stock-context';
import { vehicleRunningCosts } from '@/lib/vehicle-extra-facts';

const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

export function PrestigeFuelEstimate({ car }: { car: Car }) {
  const electric = /^(electric|bev|battery electric)$/i.test(car.fuel?.trim() ?? '');
  const combined = vehicleRunningCosts(car).find(fact => /combined/i.test(fact.label));
  const advertisedMpg = combined?.value.match(/^(\d+(?:\.\d+)?)\s*mpg$/i)?.[1];
  const [annual, setAnnual] = useState<number | null>(null);
  if (!electric && !/petrol|diesel|hybrid/i.test(car.fuel ?? '')) return null;
  const cost = electric ? 'charging' : 'fuel';

  return <section className="pre-estimate" aria-labelledby="pre-estimate-heading">
    <h2 id="pre-estimate-heading">Running Cost Calculator</h2>
    <div className="pre-estimate-panel">
      <p>Use your annual mileage, efficiency and {electric ? 'electricity tariff' : 'pump price'} to estimate what you’ll spend on {cost}.</p>
      <form onChange={() => setAnnual(null)} onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const miles = Number(data.get('annualMiles'));
        const efficiency = Number(data.get('efficiency'));
        const price = Number(data.get('unitPrice'));
        const total = miles / efficiency * (electric ? 1 : 4.54609) * price / 100;
        setAnnual(Number.isFinite(total) && efficiency > 0 ? total : null);
      }}>
        <label>Annual mileage (miles)<input required name="annualMiles" type="number" inputMode="numeric" min="1" max="1000000" step="1" /></label>
        <label>{electric ? 'Efficiency (miles/kWh)' : 'Fuel economy (UK mpg)'}<input required name="efficiency" type="number" inputMode="decimal" min="0.01" step="any" defaultValue={electric ? undefined : advertisedMpg} /></label>
        <label>{electric ? 'Electricity price (p/kWh)' : 'Fuel price (p/litre)'}<input required name="unitPrice" type="number" inputMode="decimal" min="0" step="any" /></label>
        <button className="pre-button" type="submit">Calculate</button>
      </form>
      <output aria-live="polite">{annual !== null && `Estimated ${cost} cost: ${pounds.format(annual / 12)} a month · ${pounds.format(annual)} a year.`}</output>
    </div>
  </section>;
}

