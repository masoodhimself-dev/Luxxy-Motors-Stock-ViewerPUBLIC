import { Link } from 'wouter';
import { createContext, useContext } from 'react';
import { getMakeLogoSrc } from '@/lib/make-logo';

export const AbazaDesign = createContext(false);
export const useAbazaDesign = () => useContext(AbazaDesign);
const base = '/brand/abaza';
const makes = new Set('audi bmw chevrolet fiat ford honda hyundai jaguar kia land-rover lexus mazda mercedes-benz mini mitsubishi nissan peugeot porsche renault seat skoda suzuki tesla toyota vauxhall volkswagen volvo'.split(' '));

export function abazaMakeLogo(make: string | null | undefined, darkSurface = false) {
  if (!make?.trim()) return undefined;
  const fallback = getMakeLogoSrc(make);
  const slug = fallback?.split('/').pop()?.replace(/\.svg$/, '') || make.trim().toLowerCase().replace(/\s+/g, '-');
  return makes.has(slug) ? base + '/makes/' + slug + (darkSurface ? '.webp' : '.png') : fallback || base + '/makes/unknown-make.svg';
}

const specIcons: Record<string, string> = {
  'body type': 'body-type', body: 'body-type', berths: 'berth', berth: 'berth',
  colour: 'colour', color: 'colour', doors: 'door', engine: 'engine-size', 'engine size': 'engine-size',
  'engine capacity': 'engine-size', fuel: 'fuel', 'fuel type': 'fuel', gearbox: 'gearbox', transmission: 'gearbox',
  'insurance group': 'insurance-group', make: 'make', manufacturer: 'make', mileage: 'mileage', model: 'model',
  seats: 'seats', tax: 'tax', 'road tax': 'tax', 'annual road tax': 'tax', year: 'year', 'registration year': 'year',
  co2: 'co2', 'co2 emissions': 'co2',
};
export function AbazaSpecIcon({label}: {label: string}) {
  const key = label.trim().toLowerCase().replace(/₂/g, '2');
  return <img className="abaza-spec-icon" src={base + '/icons/spec/' + (specIcons[key] || 'default') + '.svg'} width="20" height="20" alt="" aria-hidden="true" />;
}

const symbols = { mail: '\uf0e0', phone: '\uf095', heart: '\uf004', menu: '\uf0c9', whatsapp: '\uf232', previous: '←', next: '→' };
export function AbazaSymbol({ name }: {name: keyof typeof symbols}) {
  const face = name === 'previous' || name === 'next' ? 'slick' : name === 'whatsapp' ? 'brands' : name === 'heart' || name === 'mail' ? 'regular' : 'solid';
  return <i aria-hidden="true" className={'abaza-symbol abaza-symbol--' + face}>{symbols[name]}</i>;
}

export function AbazaPageTitle({kind, title}: {kind: 'stock' | 'warranty' | 'contact' | 'enquiry' | 'booking' | 'delivery' | 'compare' | 'saved' | 'part-exchange'; title: string}) {
  return <header className={'abaza-page-title abaza-page-title--' + kind}><h1>{title}</h1><nav className="az-breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">{title}</span></nav></header>;
}

// Some supplier titles omit the decimal or the opening bracket. Use the recorded capacity.
export function abazaDerivative(value: string | null | undefined, engine: string | null | undefined) {
  let text = value?.trim() || '';
  const litres = engine?.trim().match(/^(\d)\.(\d)\s*l$/i);
  if (litres && text.startsWith(litres[1] + litres[2] + ' ')) {
    text = litres[1] + '.' + litres[2] + text.slice(2);
  }
  if (text.endsWith(']') && !text.includes('[')) text = text.slice(0, -1);
  return text;
}
