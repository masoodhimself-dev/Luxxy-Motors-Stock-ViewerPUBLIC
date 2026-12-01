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
    '/design/abaza/makes/land-rover.png', '/design/abaza/makes/bmw.webp',
    '/design/abaza/icons/spec/gearbox.svg', '/design/abaza/icons/spec/co2.svg',
  ]);
  rerender(<AbazaDesign.Provider value={false}><MakeLogo make="Land Rover" /><VehicleFactIcon label="Transmission" value="Automatic" /></AbazaDesign.Provider>);
  expect(container.querySelector('[src*="/design/abaza/"]')).toBeNull();
});
