import { palette } from '@/constants/palette';
import { View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { ProductImage } from '@/components/ui/ProductImage';
import type { Availability } from '@/shared/presentations';
import { ProductIcon } from './product-chrome';

const stockLabel: Record<Availability, string> = { Disponible: 'En Stock', Pocas: 'Pocas piezas', Agotado: 'Agotado' };

export function ProductGallery({ imageUrl, availability, warehouseName }: { imageUrl: string | null; availability: Availability; warehouseName: string }) {
  return <View className="mb-4 px-4"><View className="aspect-[4/3] overflow-hidden rounded-xl bg-white shadow-xs"><ProductImage uri={imageUrl} iconSize={56} className="h-full w-full p-4" />
    <View className="absolute left-3 top-3 gap-1.5"><View className="flex-row items-center gap-1 rounded-full bg-stock-green-bg px-2.5 py-1"><ProductIcon name="stock" size={14} color={palette.stockGreen} /><Text className="text-[11px] font-bold text-stock-green">{stockLabel[availability]} · {warehouseName}</Text></View></View>
  </View></View>;
}
