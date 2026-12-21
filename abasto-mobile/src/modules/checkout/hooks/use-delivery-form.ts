import { deliveryRequestSchema, type DeliveryQuote } from '@abasto/store-contracts';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/api/client';
import { useDeliveryQuote } from './use-delivery-quote';

type Point = { lat: number; lng: number };

/**
 * Delivery data of the checkout: address, references, phone and the device location,
 * quoted against the warehouse (`POST delivery/quote`). A new warehouse or location drops the old quote.
 */
export function useDeliveryForm(warehouseId: string | undefined) {
  const [address, setAddress] = useState('');
  const [references, setReferences] = useState('');
  const [phone, setPhone] = useState('');
  const [point, setPoint] = useState<Point | null>(null);
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const quoteMutation = useDeliveryQuote();

  useEffect(() => { setPoint(null); setQuote(null); setProblem(null); }, [warehouseId]);

  async function locate() {
    if (!warehouseId || locating) return;
    setProblem(null);
    setQuote(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { setProblem('Permite el acceso a tu ubicación para calcular el costo de reparto.'); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const found = { lat: coords.latitude, lng: coords.longitude };
      setPoint(found);
      setQuote(await quoteMutation.mutateAsync({ warehouseId, ...found }));
    } catch (error) {
      setProblem(errorMessage(error, 'No pudimos obtener tu ubicación. Intenta de nuevo.'));
    } finally {
      setLocating(false);
    }
  }

  /** The `delivery` block of `POST orders`, or null while something is missing or invalid. */
  function request(cashTenderedCents?: number) {
    if (!point || !quote?.inRange) return null;
    const parsed = deliveryRequestSchema.safeParse({ address, references, phone, ...point, cashTenderedCents });
    return parsed.success ? parsed.data : null;
  }

  return { address, setAddress, references, setReferences, phone, setPhone, point, quote, locating, problem, locate, request };
}

export type DeliveryForm = ReturnType<typeof useDeliveryForm>;
