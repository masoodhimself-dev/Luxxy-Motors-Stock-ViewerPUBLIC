import { describe, expect, it } from 'vitest';
import { vehicleEquipment } from '../../public/brand/prestige/equipment.js';

describe('Prestige equipment', () => {
  it('keeps every distinct item across flat lists, grouped lists and the original capture', () => {
    const car = { specifications: { features: ['Seats', 'Audio and Communications:'] }, sourceExtras: {
      features: [' SEATS ', 'Heated seats'], featureList: ['Navigation'],
      equipmentGroups: [{ category: 'Safety', items: ['ABS', 'Navigation'] }],
      sourceCapture: { equipment: { Interior: ['Seats', 'Rear blinds'] } },
    }};
    expect(vehicleEquipment(car).items).toEqual(['Seats', 'Heated seats', 'Navigation', 'ABS', 'Rear blinds']);
  });
  it('uses archived advert equipment only in the absence of a current list', () => {
    const saved = { advert: { items: ['Camera'], recordedAt: '2026-10-24' }, sellerDescriptionItems: ['Two keys'] };
    expect(vehicleEquipment({sourceExtras:{prestigeTestEquipment:saved}})).toEqual({items:['Camera', 'Two keys'], recordedAt:'2026-10-24'});
    for (const features of [[], ['Sensors']]) {
      expect(vehicleEquipment({features, sourceExtras:{prestigeTestEquipment:saved}})).toEqual({ items:[...features,'Two keys'], recordedAt:null });
    }
  });
  it('keeps descriptions, basic specifications and headings out of an empty equipment list', () => {
    expect(vehicleEquipment({specifications:{description:'Top spec',engineSize:'2.0L'},sourceExtras:{equipmentGroups:[{category:'Interior',items:[]}]}}).items).toEqual([]);
  });
});
