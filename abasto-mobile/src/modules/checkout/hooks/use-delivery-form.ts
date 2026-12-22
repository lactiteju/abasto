import type { DeliveryQuote, MapPoint } from '@abasto/store-contracts';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/lib/api/client';
import { useMe } from '@/modules/account/hooks/use-me';
import { useBranches } from '@/modules/branches/hooks/use-branches';
import { currentAnswer, deliveryBody, deliveryHint, destinationPoint, otherDestination, phoneValue, quoteRequestId, resolveDestination } from '../lib/destination';
import { useDeliveryQuote } from './use-delivery-quote';

type Answer = { requestId: string; quote?: DeliveryQuote; error?: unknown };

/**
 * Delivery data of the checkout: destination (a saved branch or a typed address with the device location),
 * references and phone. The destination is quoted against the warehouse (`POST delivery/quote`) while
 * `delivering`; a new destination or warehouse drops the old quote.
 */
export function useDeliveryForm(warehouseId: string | undefined, delivering: boolean) {
  const me = useMe();
  const branches = useBranches();
  const [choice, setChoice] = useState<string | null>(null);
  const [address, setTypedAddress] = useState('');
  const [references, setReferences] = useState('');
  const [typedPhone, setPhone] = useState<string | null>(null);
  // The device location belongs to the warehouse it was taken for: another warehouse drops it.
  const [located, setLocated] = useState<{ warehouseId: string; point?: MapPoint; problem?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [locating, setLocating] = useState(false);
  const { mutateAsync: requestQuote } = useDeliveryQuote();

  const device = located && located.warehouseId === warehouseId ? located : null;
  const devicePoint = device?.point ?? null;
  const destination = resolveDestination(choice, branches.data);
  const other = destination.kind === 'other';
  const point = destinationPoint(destination, devicePoint);
  const phone = phoneValue(typedPhone, me.data?.phone);
  const { lat, lng } = point ?? {};
  const requestId = delivering ? quoteRequestId(warehouseId, point, attempt) : null;
  const current = currentAnswer(answer, requestId);
  const quote = current?.quote ?? null;
  const quoting = !!requestId && !current;
  const quoteProblem = current?.error
    ? errorMessage(current.error, other ? 'No pudimos obtener tu ubicación. Intenta de nuevo.' : 'No pudimos calcular el envío. Intenta de nuevo.')
    : null;

  // Forget an answer as soon as it stops matching, so going back to a destination quotes it again.
  if (answer && !current) setAnswer(null);

  useEffect(() => {
    if (!requestId || !warehouseId || lat === undefined || lng === undefined) return;
    let latest = true;
    requestQuote({ warehouseId, lat, lng }).then(
      found => { if (latest) setAnswer({ requestId, quote: found }); },
      error => { if (latest) setAnswer({ requestId, error }); },
    );
    return () => { latest = false; };
  }, [requestId, warehouseId, lat, lng, requestQuote]);

  /** Asks for the quote of the same destination again. */
  const retryQuote = () => setAttempt(value => value + 1);

  function choose(next: string) {
    setChoice(next);
    setLocated(value => value?.problem ? null : value);
  }

  function setAddress(value: string) {
    // Typing keeps "Otra dirección" even if the branches arrive afterwards.
    setChoice(otherDestination);
    setTypedAddress(value);
  }

  async function locate() {
    if (!warehouseId || locating) return;
    setChoice(otherDestination);
    setLocated(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { setLocated({ warehouseId, problem: 'Permite el acceso a tu ubicación para calcular el costo de reparto.' }); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLocated({ warehouseId, point: { lat: coords.latitude, lng: coords.longitude } });
      retryQuote();
    } catch (error) {
      setLocated({ warehouseId, problem: errorMessage(error, 'No pudimos obtener tu ubicación. Intenta de nuevo.') });
    } finally {
      setLocating(false);
    }
  }

  /** The `delivery` block of `POST orders`, or null while something is missing or invalid. */
  const request = (cashTenderedCents?: number) => deliveryBody(destination, { address, references, phone }, devicePoint, quote, cashTenderedCents);

  return {
    branches, destination, choose, address, setAddress, references, setReferences, phone, setPhone,
    point, quote, quoting, retryQuote, locating: locating || (other && quoting), locate,
    problem: (other ? device?.problem : null) ?? quoteProblem,
    canRetry: !other && !!quoteProblem,
    hint: deliveryHint(destination), request,
  };
}

export type DeliveryForm = ReturnType<typeof useDeliveryForm>;
