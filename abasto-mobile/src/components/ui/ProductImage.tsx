import { palette } from '@/constants/palette';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Image, View } from 'react-native';

type ProductImageProps = {
  uri: string | null;
  resizeMode?: 'contain' | 'cover';
  /** Classes for the image and for the placeholder tile (size, rounding). */
  className?: string;
  iconSize?: number;
};

/** Product photo, or the placeholder tile (muted box icon) when the product has none or it fails to load. */
export function ProductImage({ uri, resizeMode = 'contain', className = '', iconSize = 28 }: ProductImageProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  if (uri && uri !== failedUri) return <Image source={{ uri }} onError={() => setFailedUri(uri)} resizeMode={resizeMode} className={className} />;
  return <View className={`items-center justify-center bg-surface-container ${className}`}><SymbolView name={{ ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' }} size={iconSize} tintColor={palette.muted} /></View>;
}
