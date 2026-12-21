import { palette } from '@/constants/palette';
import { SymbolView } from 'expo-symbols';
import { Image, View } from 'react-native';

type ProductImageProps = {
  uri: string | null;
  resizeMode?: 'contain' | 'cover';
  /** Classes for the image and for the placeholder tile (size, rounding). */
  className?: string;
  iconSize?: number;
};

/** Product photo, or the placeholder tile (muted box icon) when the product has none. */
export function ProductImage({ uri, resizeMode = 'contain', className = '', iconSize = 28 }: ProductImageProps) {
  if (uri) return <Image source={{ uri }} resizeMode={resizeMode} className={className} />;
  return <View className={`items-center justify-center bg-surface-container ${className}`}><SymbolView name={{ ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' }} size={iconSize} tintColor={palette.muted} /></View>;
}
