import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import type { OutingLine } from '../lib/outing';

const SHOWN = 3;

/** Products to hand over at a stop; long orders start folded. */
export function StopLines({ lines }: { lines: readonly OutingLine[] }) {
  const [all, setAll] = useState(false);
  if (!lines.length) return null;
  const hidden = lines.length - SHOWN;

  return <View accessibilityLabel="Productos a entregar" className="rounded-2xl border border-border-warm bg-white px-4 py-3">
    <Text className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Entrega</Text>
    {(all ? lines : lines.slice(0, SHOWN)).map((line, index) => <Text key={index} className="pt-1 text-[15px] text-text-carbon">
      <Text className="text-[15px] font-bold text-text-carbon">{line.quantity} × {line.presentationName}</Text>, {line.productName}
    </Text>)}
    {hidden > 0 && <Pressable accessibilityRole="button" onPress={() => setAll(value => !value)} className="min-h-[44px] justify-center self-start">
      <Text className="text-[14px] font-bold text-primary">{all ? 'Ver menos' : `Ver ${hidden} más`}</Text>
    </Pressable>}
  </View>;
}
