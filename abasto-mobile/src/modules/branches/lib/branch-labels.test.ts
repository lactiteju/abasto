import { distanceLabel, nearestWarehouseLabel } from './branch-labels';

const point = { lat: 19, lng: -103 };

describe('distanceLabel', () => {
  it.each([[0, 'menos de 0.1 km'], [0.84, '0.8 km'], [3, '3 km'], [9.96, '10 km'], [128.4, '128 km']])('formats %d', (km, label) => {
    expect(distanceLabel(km)).toBe(label);
  });
});

describe('nearestWarehouseLabel', () => {
  it('asks for the pin when there is none', () => {
    expect(nearestWarehouseLabel({ point: null, nearestWarehouse: null })).toBe('Marca su punto en el mapa');
  });
  it('names the nearest warehouse and its distance', () => {
    expect(nearestWarehouseLabel({ point, nearestWarehouse: { id: 'w', name: 'Norte', distanceKm: 2.35 } })).toBe('Almacén más cercano: Norte · 2.4 km');
  });
  it('says nothing when no warehouse is located', () => {
    expect(nearestWarehouseLabel({ point, nearestWarehouse: null })).toBeNull();
  });
});
