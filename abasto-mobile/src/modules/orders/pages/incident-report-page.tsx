import { palette } from '@/constants/palette';
import { BrandText } from '../../../components/ui/brand-text';
import { SelectableOption } from '../../../components/ui/SelectableOption';
import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { incidentFieldsSchema, type IncidentType, type StoreOrder } from '@abasto/store-contracts';
import { errorMessage } from '@/lib/api/client';
import { money } from '@/shared/presentations';
import { IncidentContext } from '../components/incident-context';
import { IncidentHeader } from '../components/incident-header';
import { incidentCopy } from '../lib/incident-copy';
import { useOrders } from '../hooks/use-orders';
import { useIncidents, useReportIncident, type IncidentPhoto } from '../hooks/use-incidents';
import { SymbolView } from 'expo-symbols';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from '@/components/ui/safe-area-view';

type IconName = React.ComponentProps<typeof SymbolView>['name'];
const icons = { back: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' }, cart: { ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' }, truck: { ios: 'shippingbox', android: 'local_shipping', web: 'local_shipping' }, camera: { ios: 'camera', android: 'add_a_photo', web: 'add_a_photo' }, document: { ios: 'doc.text', android: 'document_scanner', web: 'document_scanner' }, bolt: { ios: 'bolt', android: 'bolt', web: 'bolt' }, send: { ios: 'paperplane', android: 'send', web: 'send' } } as const satisfies Record<string, IconName>;
function Icon({ name, color = palette.primaryContainer, size = 20 }: { name: keyof typeof icons; color?: string; size?: number }) { return <SymbolView name={icons[name]} tintColor={color} size={size} />; }
function Step({ number, title, children, count }: { number: number; title: string; children: React.ReactNode; count?: string }) { return <View className="gap-2"><View className="flex-row items-center gap-2"><View className="h-6 w-6 items-center justify-center rounded-full bg-primary"><BrandText className="text-[11px] font-bold text-white">{number}</BrandText></View><BrandText variant="display" className="flex-1 text-[18px] font-semibold text-text-carbon">{title}</BrandText>{count && <BrandText className="w-14 text-right text-[11px] font-semibold text-text-muted">{count}</BrandText>}</View>{children}</View>; }
const reasons: [IncidentType, string, string][] = [
  ['Faltante', 'Producto faltante / no venía en el bulto', 'Pagaste este producto, pero no venía completo.'],
  ['Dañado', 'Producto dañado / empaque roto o mermado', 'Bolsas ponchadas, latas aplastadas o líquido derramado en la caja.'],
  ['Producto equivocado', 'Producto equivocado', 'Variante distinta a la pedida o presentación que no corresponde.'],
];
function ProductSelection({ order, selected, reported, onSelect }: { order: StoreOrder; selected: number; reported: Set<string>; onSelect: (index: number) => void }) { return <Step number={1} title="Selecciona el producto afectado" count={`${order.lines.length} ${order.lines.length === 1 ? 'item' : 'items'}`}>{order.lines.map((item, index) => { const blocked = reported.has(item.id); return <SelectableOption key={item.id} selected={selected === index} onPress={() => !blocked && onSelect(index)} accessibilityLabel={item.productName} className={`min-h-[72px] flex-row items-center gap-2 rounded-xl bg-surface-container-lowest p-2 ${selected === index ? 'border-2 border-primary shadow-xs' : ''} ${blocked ? 'opacity-60' : ''}`}><BrandText className="w-5 text-[20px] text-primary">{selected === index ? '◉' : '○'}</BrandText><View className="h-12 w-12 items-center justify-center rounded-lg bg-surface-container"><Icon name="truck" color={palette.muted} /></View><View className="flex-1"><BrandText numberOfLines={1} variant={index === 0 ? "display" : "body"} className={`${index === 0 ? 'text-[18px] leading-6' : 'text-[14px]'} font-semibold text-text-carbon`}>{item.productName}</BrandText><BrandText numberOfLines={2} className="text-[11px] text-text-muted">{item.quantity} × {item.presentationName}</BrandText><BrandText className="text-[11px] font-bold text-primary">{money(item.lineTotalCents)} total</BrandText></View><BrandText className={`text-[11px] ${selected === index && !blocked ? 'rounded-sm bg-maize-gold px-2 py-1 font-bold' : 'text-text-muted'}`}>{blocked ? 'Reporte abierto' : selected === index ? 'Seleccionado' : 'Sin reporte'}</BrandText></SelectableOption>; })}</Step>; }
function ReasonSelection({ selected, onSelect }: { selected: number; onSelect: (index: number) => void }) { return <Step number={2} title="¿Cuál es el motivo del reclamo?">{reasons.map(([, title, description], index) => <SelectableOption key={title} selected={selected === index} onPress={() => onSelect(index)} accessibilityLabel={title} className={`min-h-[74px] flex-row gap-3 rounded-xl p-3 ${selected === index ? 'bg-primary' : 'bg-white'}`}><BrandText className={`w-5 text-[20px] ${selected === index ? 'text-maize-gold' : 'text-primary'}`}>{selected === index ? '◉' : '○'}</BrandText><View className="flex-1"><BrandText variant="display" className={`text-[18px] font-semibold ${selected === index ? 'text-white' : 'text-text-carbon'}`}>{title}</BrandText><BrandText className={`mt-0.5 text-[12px] ${selected === index ? 'text-white' : 'text-text-muted'}`}>{description}</BrandText></View></SelectableOption>)}</Step>; }
function Quantity({ line, received, quantity, setQuantity }: { line: StoreOrder['lines'][number]; received: string; quantity: number; setQuantity: (value: number) => void }) { return <Step number={3} title="Cantidad afectada y solución"><View className="gap-4 rounded-xl bg-white p-4"><View><BrandText className="mb-2 font-bold">Cantidad reportada:</BrandText><View className="flex-row items-center justify-between rounded-lg bg-surface-container-low p-3"><View className="flex-1"><BrandText className="font-semibold">{quantity} × {line.presentationName}</BrandText><BrandText className="text-[12px] text-text-muted">De {line.quantity} {received}</BrandText></View><View className="flex-row items-center gap-3"><Pressable onPress={() => setQuantity(Math.max(1, quantity - 1))} accessibilityLabel="Reducir cantidad"><BrandText className="text-xl">−</BrandText></Pressable><BrandText>{quantity}</BrandText><Pressable onPress={() => setQuantity(Math.min(line.quantity, quantity + 1))} accessibilityLabel="Aumentar cantidad"><BrandText className="text-xl">+</BrandText></Pressable></View></View></View><View className="gap-1 rounded-lg bg-stock-green-bg p-3"><BrandText className="font-bold text-stock-green">¿Cómo lo resolvemos?</BrandText><BrandText className="text-[12px]">El almacén revisa tu reporte y te responde con una reposición o lo arregla contigo en persona. Verás el resultado en tu pedido.</BrandText></View></View></Step>; }
function Evidence({ photo, onPick, onRemove, comment, setComment }: { photo: IncidentPhoto | null; onPick: () => void; onRemove: () => void; comment: string; setComment: (value: string) => void }) { return <Step number={4} title="Evidencia y comentarios"><View className="gap-4 rounded-xl bg-white p-4"><View><BrandText className="mb-2 font-bold">Foto del producto o empaque:</BrandText><View className="items-center gap-2 rounded-xl bg-surface-container-low p-4"><Icon name="camera" size={28} /><Pressable accessibilityLabel="Tomar o elegir foto" onPress={onPick}><BrandText className="text-center font-bold text-primary underline">{photo ? 'Cambiar foto' : 'Tomar foto o subir imagen'}</BrandText></Pressable><BrandText className="text-center text-[12px] text-text-muted">Asegúrate de que se vea el daño o el producto equivocado</BrandText>{photo && <View className="w-full flex-row items-center gap-2 rounded-lg bg-white p-2"><Image source={{ uri: photo.uri }} className="h-10 w-10 rounded-md" /><BrandText numberOfLines={1} className="flex-1 text-[12px]">{photo.name}</BrandText><Pressable accessibilityLabel="Eliminar foto" onPress={onRemove}><BrandText>×</BrandText></Pressable></View>}</View></View><View><View className="flex-row justify-between"><BrandText className="font-bold">Comentarios adicionales:</BrandText><BrandText className="text-[11px] text-text-muted">{comment.length} / 300 car.</BrandText></View><TextInput multiline maxLength={300} value={comment} onChangeText={setComment} className="mt-2 min-h-20 rounded-lg bg-surface-container-low p-3 text-[14px] text-text-carbon" /></View></View></Step>; }
export default function IncidentReportPage() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const { type } = useLocalSearchParams<{ type?: string }>();
  const orders = useOrders();
  const incidents = useIncidents();
  const report = useReportIncident();
  const order = (orders.data ?? []).find(item => item.id === orderId);
  const [product, setProduct] = useState(0);
  const [reason, setReason] = useState(Math.max(0, reasons.findIndex(([value]) => value === type)));
  const [quantity, setQuantity] = useState(1);
  const [photo, setPhoto] = useState<IncidentPhoto | null>(null);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState(false);
  const reported = new Set((incidents.data ?? []).filter(item => item.status === 'Abierta').map(item => item.lineId));
  const line = order?.lines[product];
  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    const asset = result.assets?.[0];
    if (!asset) return;
    const mime = asset.mimeType ?? 'image/jpeg';
    setPhoto({ uri: asset.uri, type: mime, name: asset.fileName ?? `incidencia.${mime.split('/')[1] ?? 'jpg'}` });
  }
  function send() {
    if (!order || !line || report.isPending || created) return;
    if (reported.has(line.id)) return setError('Ya hay un reporte abierto para este producto.');
    const parsed = incidentFieldsSchema.safeParse({ lineId: line.id, type: reasons[reason][0], quantity, description: comment });
    if (!parsed.success) return setError('Revisa los datos del reporte.');
    if (!photo) return setError('Agrega una foto como evidencia.');
    setError(null);
    report.mutate({ orderId: order.id, fields: parsed.data, photo }, { onSuccess: () => setCreated(true), onError: failure => setError(errorMessage(failure)) });
  }
  if (!order || !line) return <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface"><IncidentHeader /><View className="items-center gap-3 p-8"><BrandText className="text-center text-text-muted">{orders.isPending ? 'Cargando tu pedido…' : 'Elige un pedido de hoy, ya entregado o recogido, desde Pedidos para reportar un problema.'}</BrandText><Pressable onPress={() => router.push('/pedidos')} className="h-12 items-center justify-center rounded-lg bg-surface-container px-6"><BrandText className="font-bold text-text-carbon">Ir a Pedidos</BrandText></Pressable></View></SafeAreaView>;
  return <SafeAreaView edges={['top', 'bottom']} className="flex-1 bg-surface"><IncidentHeader order={order} /><ScrollView showsVerticalScrollIndicator={false}><View className="gap-4 px-4 pb-8 pt-2"><IncidentContext order={order} /><ProductSelection order={order} selected={product} reported={reported} onSelect={index => { setProduct(index); setQuantity(1); }} /><ReasonSelection selected={reason} onSelect={setReason} /><Quantity line={line} received={incidentCopy(Boolean(order.delivery)).received} quantity={quantity} setQuantity={setQuantity} /><Evidence photo={photo} onPick={() => void pickPhoto()} onRemove={() => setPhoto(null)} comment={comment} setComment={setComment} />{error && <BrandText accessibilityRole="alert" className="text-[12px] font-bold text-primary">{error}</BrandText>}<Pressable accessibilityLabel="Enviar reporte" onPress={send} disabled={created || report.isPending} className="h-[52px] flex-row items-center justify-center gap-2 rounded-lg bg-primary"><Icon name="send" color="white" /><BrandText className="text-[18px] font-bold text-white">{created ? 'Reporte registrado' : report.isPending ? 'Enviando…' : 'Enviar reporte'}</BrandText></Pressable>{created && <View className="flex-row items-center gap-3 rounded-xl bg-text-carbon p-4"><View className="rounded-full bg-stock-green px-2 py-1"><BrandText className="text-white">✓</BrandText></View><View className="flex-1"><BrandText className="font-bold text-white">Reporte creado</BrandText><BrandText className="text-white">El almacén revisará tu reporte. Verás el resultado en tu pedido.</BrandText></View></View>}</View></ScrollView></SafeAreaView>;
}
