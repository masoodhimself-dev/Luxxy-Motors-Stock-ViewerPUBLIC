import { abazaDerivative } from "./abaza-assets";
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { MakeLogo } from '../make-logo';
import { VehicleFactIcon } from '../vehicle-fact-icon';
import { AbazaDesign } from './abaza-assets';

it('uses the supplied logos on light and dark surfaces and the corresponding icon for each recorded fact', () => {
  const { container, rerender } = render(<AbazaDesign.Provider value={true}>
    <MakeLogo make="Land Rover" /><MakeLogo make="BMW" darkSurface />
    <VehicleFactIcon label="Transmission" value="Automatic" /><VehicleFactIcon label="CO₂ emissions" />
  </AbazaDesign.Provider>);
  expect(Array.from(container.querySelectorAll('img'), image => image.getAttribute('src'))).toEqual([
    '/brand/abaza/makes/land-rover.png', '/brand/abaza/makes/bmw.webp',
    '/brand/abaza/icons/spec/gearbox.svg', '/brand/abaza/icons/spec/co2.svg',
  ]);
  rerender(<AbazaDesign.Provider value={false}><MakeLogo make="Land Rover" /><VehicleFactIcon label="Transmission" value="Automatic" /></AbazaDesign.Provider>);
  expect(container.querySelector('[src*="/brand/abaza/"]')).toBeNull();
});

it('renders a malformed imported derivative using the recorded engine size', () => {
  expect(abazaDerivative('30 D-4D Invincible 5dr Auto 173]', '3.0L')).toBe('3.0 D-4D Invincible 5dr Auto 173');
  expect(abazaDerivative('30 TFSI [Sport]', '1.0L')).toBe('30 TFSI [Sport]');
});
