import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, TextInput, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { StateMessage } from '@/components/ui/StateMessage';
import type { DeliveryForm } from '../hooks/use-delivery-form';
import { DestinationOptions } from './destination-options';
import { QuoteResult } from './quote-result';

const input = 'min-h-11 flex-1 py-1.5 text-[13px] text-text-carbon';

/** A branch without a pin cannot be quoted: send the customer to mark it. */
function MissingPoint({ branchId }: { branchId: string }) {
  return (
    <View className="gap-2 rounded-2xl border border-border-warm bg-white p-3">
      <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">Esta sucursal no tiene su punto en el mapa, así que no podemos calcular el envío.</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Marcar en el mapa"
        onPress={() => router.push({ pathname: '/sucursal', params: { branchId } })}
        className="h-11 items-center justify-center rounded-full bg-primary active:opacity-80">
        <Text className="text-[14px] font-bold text-white">Marcar en el mapa</Text>
      </Pressable>
    </View>
  );
}

/** Home delivery: where to (saved branch or another address), contact data and the quote. */
export function DeliveryDetails({ form, onPickup }: { form: DeliveryForm; onPickup: () => void }) {
  const { destination, branches, quote } = form;
  const other = destination.kind === 'other';
  return (
    <View className="gap-2">
      {!branches.data && (branches.isError
        ? <StateMessage kind="error" className="p-2" message="No se pudieron cargar tus sucursales." onRetry={() => void branches.refetch()} />
        : branches.isLoading && <StateMessage kind="loading" className="p-2" message="Cargando tus sucursales…" />)}
      {!!branches.data?.length && <>
        <Text className="text-[14px] font-bold text-text-carbon">¿A dónde lo llevamos?</Text>
        <DestinationOptions branches={branches.data} destination={destination} onChoose={form.choose} />
      </>}
      {other && <Field className="border border-border-warm px-3"><TextInput accessibilityLabel="Dirección de entrega" placeholder="Calle, número y colonia" value={form.address} onChangeText={form.setAddress} maxLength={300} className={input} /></Field>}
      <Field className="border border-border-warm px-3"><TextInput accessibilityLabel="Referencias" placeholder="Referencias (opcional)" value={form.references} onChangeText={form.setReferences} maxLength={300} className={input} /></Field>
      <Field className="border border-border-warm px-3"><TextInput accessibilityLabel="Teléfono de contacto" placeholder="Teléfono / WhatsApp" keyboardType="phone-pad" value={form.phone} onChangeText={form.setPhone} maxLength={20} className={input} /></Field>
      {other && (
        <Button className={`min-h-11 gap-2 rounded-lg py-2.5 ${form.locating ? 'opacity-50' : ''}`} accessibilityLabel="Usar mi ubicación actual" disabled={form.locating} onPress={() => void form.locate()}>
          <SymbolView name={{ ios: 'mappin', android: 'location_on', web: 'location_on' }} size={18} tintColor="white" />
          <Text className="font-bold text-white">{form.locating ? 'Obteniendo ubicación…' : form.point ? 'Actualizar mi ubicación' : 'Usar mi ubicación actual'}</Text>
        </Button>
      )}
      {destination.kind === 'branch' && !destination.branch.point && <MissingPoint branchId={destination.branch.id} />}
      {!other && form.quoting && <StateMessage kind="loading" className="p-2" message="Calculando el envío…" />}
      {form.problem && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">{form.problem}</Text>}
      {form.canRetry && (
        <Pressable accessibilityRole="button" accessibilityLabel="Reintentar el cálculo del envío" onPress={form.retryQuote} className="h-11 items-center justify-center rounded-full border border-border-warm bg-white active:opacity-70">
          <Text className="text-[14px] font-bold text-primary">Reintentar</Text>
        </Pressable>
      )}
      {quote && <QuoteResult quote={quote} from={other ? 'Estás' : 'Tu sucursal está'} onPickup={onPickup} />}
    </View>
  );
}
