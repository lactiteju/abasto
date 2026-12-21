import { Image, View } from 'react-native';
import { QuantityStepper } from '../../../components/ui/QuantityStepper';
import { PresentationSelector } from '../../../components/ui/PresentationSelector';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { boxAndPiece, money, pieceLabel, presentationById, unitName, type Presentation } from '@/shared/presentations';
import { CartIcon } from './cart-chrome';

export type CartLine = { name: string; pack: string; presentations: Presentation[]; presentationId: string; quantity: number; image: string };

export const initialCartLines: CartLine[] = [
  { name: 'Coca-Cola Original 600 ml', pack: 'Caja × 24 botellas', presentations: boxAndPiece('Caja', 24, 41280, 1800), presentationId: 'box', quantity: 2, image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCkaeDtu6mmj_1v9LI2GQLClfftROgboRbY2CplrzygAaHhDxmqrcce0NDB2twTf-WNIIJzyg_JGSVAevdH9ubyBOLV7zNSvXgTnj5_cRidrsAbM1u8avSCUPO_ETeBfvGFXumLyDHuMJuDaTDBImhM-zjZqBhOWowFkqXCEg1RKGpQMRwcBdC0M0X5KC0vjaGQ8nTLfIHvVHff67LXlNwqOo_Gbd9MgHxq7_Hku9zekcsycWTRwqDuOQ' },
  { name: 'Sabritas Clásicas Sal 45g', pack: 'Caja × 30 bolsas', presentations: boxAndPiece('Caja', 30, 48000, 1700), presentationId: 'box', quantity: 1, image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD4zjV8lkaud4_2yAnHBHhsrS352Qzb0ECstN1ML1U8HE3r0QfX3ke-06DLfByfCQ_Y1X8R5uhQ2-zjz_aR70LcmI8G1Y0GRSrEwy-E8b_e3FqIqViP56CcyDtxRwQcFiuRJAiBsfERz1cPrgQ4Oc_7Tqg8akKTlQQB_rq9o-i-JXjgWFnRavv7euoqMaw5qiF5jJW1nrSRWsv_AuZeeYGAMD-dOAVkhkOPKzxLTNl8GkQGgzbLYoOydA' },
  { name: 'Cerveza Victoria 355 ml', pack: 'Cartón × 24 botellas', presentations: boxAndPiece('Cartón', 24, 45600, 2000), presentationId: 'box', quantity: 1, image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBA7SZO3gg6ofyKBW1iBfHM4r6KJ-_S7igO9aablHwGvNjQT4io6B0BbiCXhBCYnEBS4WrzP6Dt_v6SiQxAuSu3xAU4FIZGQPiAe3Wm3euKN8EW12cE3eVZ3UkazZ0EGn1s7oIcBdvkp64n7lnUY06Vgyh6GaZgeLlQMjVRTUgjtUzqbDJbn9zN25YTy-6dKIiV6-Zwqub_h2GtDEa_2EyAjp_lVvI0z4ews9mpsPDqloJ_Pobt1VFYQw' },
];

export const cartTotalCents = (lines: CartLine[]) => lines.reduce((sum, line) => sum + presentationById(line.presentations, line.presentationId).priceCents * line.quantity, 0);

export function CartItems({ lines, onSelectPresentation }: { lines: CartLine[]; onSelectPresentation: (name: string, presentationId: string) => void }) {
  return <View className="gap-3 px-3">{lines.map((item) => {
    const presentation = presentationById(item.presentations, item.presentationId);
    return <View key={item.name} className="gap-2 rounded-lg bg-white px-3 pb-4 pt-3 shadow-xs"><View className="flex-row justify-between gap-2"><View className="min-w-0 flex-1 flex-row gap-3"><Image source={{ uri: item.image }} resizeMode="cover" className="h-16 w-16 rounded-md bg-surface-container" /><View className="min-w-0 flex-1"><Text variant="display" numberOfLines={1} className="text-[18px] font-semibold leading-6 text-text-carbon">{item.name}</Text><Text className="text-[12px] text-text-muted">{item.pack}</Text><View className="mt-1 flex-row items-center gap-1.5"><Text className="rounded-sm bg-stock-green-bg px-1.5 py-0.5 text-[11px] font-extrabold text-stock-green">{presentation.name} · {pieceLabel(presentation)}</Text></View></View></View></View><PresentationSelector presentations={item.presentations} selectedId={presentation.id} onSelect={id => onSelectPresentation(item.name, id)} label={item.name} /><View className="flex-row items-center justify-between pt-2"><QuantityStepper className="flex-row items-center rounded-lg bg-surface-container p-0.5" decreaseClassName="h-9 w-9 items-center justify-center" increaseClassName="h-9 w-9 items-center justify-center" decreaseLabel={`Reducir ${item.name} (vista de demostración)`} increaseLabel={`Aumentar ${item.name} (vista de demostración)`} decreaseIcon={<CartIcon name="minus" size={18} />} increaseIcon={<CartIcon name="add" size={18} />} value={<Text variant="display" className="w-8 text-center text-[18px] font-semibold text-text-carbon">{item.quantity}</Text>} /><View className="items-end"><Text variant="display" className="text-[22px] font-extrabold leading-[26px] text-text-carbon">{money(presentation.priceCents * item.quantity)}</Text><Text className="text-[12px] text-text-muted">{money(presentation.priceCents)} c/{unitName(presentation)}</Text></View></View></View>;
  })}</View>;
}
