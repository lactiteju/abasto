import { initialView } from './initial-view';

const saved = { lat: 19.24, lng: -103.72 };
const warehouse = { lat: 20.67, lng: -103.35 };

describe('initialView', () => {
  it('starts on the saved pin', () => {
    expect(initialView(saved, warehouse)).toEqual({ center: [-103.72, 19.24], zoom: 16 });
  });
  it('else on the warehouse', () => {
    expect(initialView(null, warehouse)).toEqual({ center: [-103.35, 20.67], zoom: 13 });
  });
  it('else on a wide view of Mexico', () => {
    expect(initialView(null, null)).toEqual({ center: [-102.55, 23.63], zoom: 4 });
    expect(initialView(null, undefined)).toEqual({ center: [-102.55, 23.63], zoom: 4 });
  });
});
