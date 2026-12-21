import { palette } from '@/constants/palette';
import { useState } from 'react';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { Field as InputSurface } from '../../../components/ui/Field';
import { IconButton } from '../../../components/ui/IconButton';
import { ActivityIndicator, ImageBackground, Pressable, ScrollView, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { registrationFieldsSchema, type Registration } from '@abasto/store-contracts';
import { errorMessage } from '@/lib/api/client';
import { getPushToken } from '@/lib/push';
import { useMyRegistration, useRegistrationWarehouses, type FacadePhoto } from '../hooks/use-registration';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { router } from 'expo-router';
import { goBack } from '@/lib/navigation';
import { SymbolView } from 'expo-symbols';

type IconName = React.ComponentProps<typeof SymbolView>['name'];
const icons = { back: 'arrow_back', store: 'storefront', camera: 'photo_camera', name: 'store', person: 'person', phone: 'call', mail: 'mail', address: 'local_shipping', warehouse: 'warehouse', schedule: 'schedule', check: 'check_circle', forward: 'arrow_forward' } as const;
function Icon({ name, color = palette.carbon, size = 20 }: { name: keyof typeof icons; color?: string; size?: number }) { const symbol = { ios: icons[name], android: icons[name], web: icons[name] } as IconName; return <SymbolView name={symbol} tintColor={color} size={size} />; }
function Header() { return <View className="h-16 flex-row items-center bg-surface px-4"><View className="min-w-0 flex-1 flex-row items-center gap-1"><IconButton onPress={() => goBack('/login')} accessibilityLabel="Volver"><Icon name="back" size={24} /></IconButton><Text className="text-[18px] font-bold text-text-carbon">Registro De Negocio</Text></View></View>; }
function Field({ label, value, onChangeText, icon, multiline = false, hint, ...input }: { label: string; value: string; onChangeText: (value: string) => void; icon?: keyof typeof icons; multiline?: boolean; hint?: string } & Pick<React.ComponentProps<typeof TextInput>, 'keyboardType' | 'autoCapitalize' | 'autoComplete' | 'maxLength'>) { return <View className="gap-1.5"><View className="flex-row items-start justify-between"><Text className="min-w-0 flex-1 text-[12px] font-bold leading-4 text-text-carbon">{label}<Text className="text-primary"> *</Text></Text>{hint && <Text className="shrink-0 text-[11px] leading-4 text-text-muted">{hint}</Text>}</View><InputSurface className="shadow-xs">{icon && <View className="pl-3.5"><Icon name={icon} color={palette.muted} size={20} /></View>}<TextInput {...input} accessibilityLabel={label} value={value} onChangeText={onChangeText} multiline={multiline} className={`min-w-0 flex-1 py-3 text-[14px] leading-5 text-text-carbon ${icon ? 'pl-3 pr-4' : 'px-3'} ${multiline ? 'min-h-[69px]' : ''}`} style={multiline ? { textAlignVertical: 'top' } : undefined} /></InputSurface></View>; }
function FacadePicker({ photo, onPick }: { photo: FacadePhoto | null; onPick: () => void }) { return <View className="gap-2"><Text className="text-[12px] font-bold leading-4 text-text-carbon">Foto de la fachada <Text className="text-primary">*</Text></Text><Pressable accessibilityLabel="Elegir foto de la fachada" onPress={onPick}><ImageBackground source={photo ? { uri: photo.uri } : undefined} className="h-44 overflow-hidden rounded-xl bg-surface-container"><View className="flex-1 items-center justify-center gap-1"><View className="h-11 w-11 items-center justify-center rounded-full bg-primary-container"><Icon name="camera" color="white" size={22} /></View><Text className="rounded-sm bg-primary px-2 py-0.5 text-[11px] font-bold text-white">{photo ? 'Cambiar foto' : 'Tomar o elegir foto'}</Text></View></ImageBackground></Pressable></View>; }
const statusCopy: Record<Registration['status'], { title: string; detail: (r: Registration) => string }> = {
  Pendiente: { title: 'Solicitud en revisión', detail: r => `${r.warehouseName} revisará los datos de ${r.businessName}. Vuelve a abrir esta pantalla para ver el resultado.` },
  Aprobada: { title: '¡Solicitud aprobada!', detail: r => `${r.businessName} ya puede comprar en ${r.warehouseName}. Inicia sesión con el usuario y la contraseña que te entregó el almacén.` },
  Rechazada: { title: 'Solicitud rechazada', detail: r => r.reason ?? 'El almacén no pudo aprobar tu solicitud.' },
};
function StatusView({ registration, onRefresh, onNew, refreshing }: { registration: Registration; onRefresh: () => void; onNew: () => void; refreshing: boolean }) {
  const copy = statusCopy[registration.status];
  const tone = registration.status === 'Aprobada' ? 'bg-stock-green-bg' : registration.status === 'Rechazada' ? 'bg-surface-container' : 'bg-surface-container-low';
  return <View className="gap-4 px-3 pt-3"><View className={`gap-2 rounded-xl p-4 shadow-xs ${tone}`}><View className="flex-row items-center gap-2"><Icon name={registration.status === 'Pendiente' ? 'schedule' : 'check'} color={palette.primary} size={24} /><Text variant="display" className="text-[18px] font-bold text-text-carbon">{copy.title}</Text></View><Text accessibilityLabel={`Estado: ${registration.status}`} className="text-[12px] font-bold uppercase text-primary">{registration.status}</Text><Text className="text-[13px] leading-5 text-text-muted">{copy.detail(registration)}</Text></View>
    {registration.status === 'Aprobada' && <Pressable onPress={() => router.replace('/login')} className="h-[52px] items-center justify-center rounded-lg bg-red-institutional shadow-md"><Text variant="display" className="text-[18px] font-bold text-white">Iniciar sesión</Text></Pressable>}
    {registration.status === 'Pendiente' && <Pressable onPress={onRefresh} className="h-[52px] items-center justify-center rounded-lg bg-surface-container"><Text className="text-[14px] font-bold text-text-carbon">{refreshing ? 'Actualizando...' : 'Actualizar estado'}</Text></Pressable>}
    {registration.status === 'Rechazada' && <Pressable onPress={onNew} className="h-[52px] items-center justify-center rounded-lg bg-red-institutional shadow-md"><Text variant="display" className="text-[18px] font-bold text-white">Enviar una nueva solicitud</Text></Pressable>}
  </View>;
}
export default function BusinessRegistrationPage() {
  const { id, status, submit, forget } = useMyRegistration();
  const warehouses = useRegistrationWarehouses();
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<FacadePhoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosenWarehouse = warehouseId ?? warehouses.data?.[0]?.id ?? null;

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    const asset = result.assets?.[0];
    if (!asset) return;
    const type = asset.mimeType ?? 'image/jpeg';
    setPhoto({ uri: asset.uri, type, name: asset.fileName ?? `fachada.${type.split('/')[1] ?? 'jpg'}` });
  }
  async function send() {
    if (submit.isPending) return;
    const parsed = registrationFieldsSchema.safeParse({ businessName, contactName, phone, email, address, warehouseId: chosenWarehouse ?? '' });
    if (!parsed.success) return setError(!chosenWarehouse ? 'Elige el almacén donde comprarás.' : fieldProblem(parsed.error.issues[0]?.path[0]));
    if (!photo) return setError('Agrega la foto de la fachada.');
    setError(null);
    // Ask before sending so the approval can reach this phone; a refusal just means no push.
    const push = await getPushToken({ ask: true });
    submit.mutate({ fields: push ? { ...parsed.data, pushToken: push.token, pushPlatform: push.platform } : parsed.data, photo }, { onError: failure => setError(errorMessage(failure)) });
  }
  const registration = id ? status.data : undefined;
  return <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface"><Header />
    {id && status.isPending ? <View className="items-center p-8"><ActivityIndicator /></View>
    : registration ? <ScrollView showsVerticalScrollIndicator={false}><StatusView registration={registration} refreshing={status.isFetching} onRefresh={() => void status.refetch()} onNew={forget} /></ScrollView>
    : id && status.isError ? <View className="gap-3 p-4"><Text className="text-[13px] text-text-muted">No pudimos cargar tu solicitud. Revisa tu conexión.</Text><Pressable onPress={() => void status.refetch()} className="h-12 items-center justify-center rounded-lg bg-surface-container"><Text className="font-bold text-text-carbon">Reintentar</Text></Pressable><Pressable onPress={forget} className="items-center py-2"><Text className="text-[12px] font-bold text-primary">Enviar una nueva solicitud</Text></Pressable></View>
    : <><ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}><View className="gap-4 px-3 pb-32 pt-3"><View className="flex-row gap-3 overflow-hidden rounded-xl bg-surface-container-low p-4 shadow-xs"><View className="mt-0.5 h-10 w-10 items-center justify-center rounded-xl bg-maize-gold/20"><Icon name="store" color={palette.maizeDark} size={24} /></View><View className="flex-1"><Text variant="display" className="text-[18px] font-bold leading-6 text-text-carbon">Registra tu negocio para comprar</Text><Text className="mt-1 text-[12px] leading-5 text-text-muted">Envía tus datos al almacén. Cuando lo apruebe te entregará tu usuario y contraseña.</Text></View><View className="absolute -bottom-4 -right-4 h-16 w-16 rounded-full bg-maize-gold/10" /></View>
      <Field label="Nombre del negocio" icon="name" value={businessName} onChangeText={setBusinessName} maxLength={120} />
      <Field label="Nombre del responsable" icon="person" value={contactName} onChangeText={setContactName} maxLength={120} />
      <Field label="Teléfono / WhatsApp" icon="phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={20} />
      <Field label="Correo" icon="mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={160} />
      <Field label="Dirección" icon="address" value={address} onChangeText={setAddress} multiline maxLength={300} />
      <View className="gap-2"><Text className="text-[12px] font-bold leading-4 text-text-carbon">Almacén donde comprarás <Text className="text-primary">*</Text></Text>{warehouses.isError ? <Pressable onPress={() => void warehouses.refetch()}><Text className="text-[12px] text-primary">No pudimos cargar los almacenes. Toca para reintentar.</Text></Pressable> : <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-3" contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>{(warehouses.data ?? []).map(item => <Pressable key={item.id} accessibilityLabel={`Almacén ${item.name}`} onPress={() => setWarehouseId(item.id)} className={`flex-row items-center gap-1.5 rounded-lg px-3.5 py-2.5 ${chosenWarehouse === item.id ? 'bg-primary' : 'bg-surface-container'}`}><Icon name="warehouse" color={chosenWarehouse === item.id ? 'white' : palette.carbon} size={18} /><Text className={`text-[12px] font-bold leading-4 ${chosenWarehouse === item.id ? 'text-white' : 'text-text-carbon'}`}>{item.name}</Text></Pressable>)}</ScrollView>}</View>
      <FacadePicker photo={photo} onPick={() => void pickPhoto()} />
    </View></ScrollView>
    <View className="gap-2 bg-surface px-3 pb-2 pt-3 shadow-lg">{error && <Text accessibilityRole="alert" className="text-[12px] font-bold text-primary">{error}</Text>}<Pressable accessibilityLabel="Enviar solicitud" onPress={() => void send()} className="h-[52px] flex-row items-center justify-center gap-2 rounded-lg bg-red-institutional shadow-md"><Text variant="display" className="text-[18px] font-bold text-white">{submit.isPending ? 'Enviando solicitud...' : 'Enviar solicitud'}</Text>{!submit.isPending && <Icon name="forward" color="white" size={22} />}</Pressable></View></>}
  </SafeAreaView>;
}
const problems: Record<string, string> = { businessName: 'Escribe el nombre del negocio.', contactName: 'Escribe el nombre del responsable.', phone: 'Escribe un teléfono de 10 dígitos o más.', email: 'Escribe un correo válido.', address: 'Escribe la dirección del negocio.' };
const fieldProblem = (field: unknown) => problems[String(field)] ?? 'Revisa los datos e intenta de nuevo.';
