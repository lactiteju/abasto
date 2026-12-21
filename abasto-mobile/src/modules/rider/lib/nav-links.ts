export type Coordinate = { latitude: number; longitude: number };

/** Google Maps directions to the destination (opens the app when installed, the browser otherwise). */
export const googleMapsUrl = ({ latitude, longitude }: Coordinate) =>
  `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`;

export const wazeUrl = ({ latitude, longitude }: Coordinate) => `https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`;

export const telUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;
