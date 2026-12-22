import { palette } from '@/constants/palette';
import { View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { PresentationSelector } from '../../../components/ui/PresentationSelector';
import { money, pieceCents, type Presentation } from '@/shared/presentations';
import { ProductIcon, type ProductIconName } from './product-chrome';

const card = 'mb-4 mx-4 rounded-xl bg-white p-4 shadow-xs';

export function ProductPricing({ presentation }: { presentation: Presentation }) {
  return <View className={card}><View className="flex-row items-start justify-between"><View><Text className="text-[11px] font-bold leading-[14px] uppercase tracking-wider text-text-muted">Precio por {presentation.name}{presentation.factor > 1 ? ` (${presentation.factor} Pzas)` : ''}</Text><View className="mt-0.5 flex-row items-baseline gap-2"><Text variant="display" className="text-[22px] font-extrabold leading-[26px] text-red-institutional">{money(presentation.priceCents)}</Text></View></View><View className="items-end"><Text className="text-[11px] font-bold leading-[14px] uppercase tracking-wider text-text-muted">Costo Unitario</Text><Text variant="display" className="mt-0.5 text-[18px] font-semibold leading-6 text-text-carbon">{money(pieceCents(presentation))} <Text className="text-[11px] font-normal text-text-muted">/ pza</Text></Text></View></View>
  </View>;
}

const tiers = [
  { range: '1-2', label: '1 a 2 Cajas', net: '$17.20 neto por pieza', price: '$412.80 c/u', detail: 'Precio Base' },
  { range: '3-5', label: '3 a 5 Cajas', net: '$16.58 neto por pieza', price: '$398.00 c/u', detail: '+$130.08 margen x caja' },
  { range: '6+', label: '6 o más Cajas', net: '$16.04 neto por pieza', price: '$385.00 c/u', detail: 'Tarima / Camión' },
];
export function ProductVolumeTiers() {
  return <View className={card}>
    <View className="mb-3 flex-row items-center justify-between">
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        <ProductIcon name="tiers" color={palette.primaryContainer} size={22} />
        <Text variant="display" className="min-w-0 flex-1 text-[18px] font-semibold leading-6 text-text-carbon">Escala de Descuento por Volumen</Text>
      </View>
      <Text className="w-[74px] text-[11px] font-bold leading-[14px] text-text-muted">Mayoreo Directo</Text>
    </View>
    <View className="gap-2.5">{tiers.map((tier, index) => <View key={tier.range} className="rounded-lg bg-surface-container-low p-3">
      {index === 1 && <View className="mb-1.5 flex-row justify-between gap-1"><View className="flex-row items-center gap-1 rounded-full bg-maize-gold px-2 py-0.5"><ProductIcon name="star" size={13} /><Text className="text-[11px] font-bold">Recomendado para fin de semana</Text></View><Text className="rounded-sm bg-red-warm/10 px-2 py-0.5 text-[11px] font-bold text-red-warm">Ahorra 8%</Text></View>}
      <View className="flex-row items-center justify-between gap-2">
        <View style={{ flex: index === 2 ? 1 : 1.7 }} className="min-w-0 flex-row items-center gap-3">
          <View className={`h-7 w-7 shrink-0 items-center justify-center rounded-full ${index === 1 ? 'bg-red-institutional' : 'bg-surface-container-highest'}`}><Text className={`text-[11px] font-bold ${index === 1 ? 'text-white' : 'text-text-carbon'}`}>{tier.range}</Text></View>
          <View className="min-w-0 flex-1"><Text className="text-[12px] font-bold leading-4 text-text-carbon">{tier.label}</Text><Text className={`text-[12px] leading-4 ${index ? 'font-semibold text-stock-green' : 'text-text-muted'}`}>{tier.net}</Text></View>
        </View>
        <View className="min-w-0 flex-1 items-end">
          <View className="min-w-0 flex-row items-center justify-end gap-1">{index === 2 && <Text className="shrink-0 rounded-sm bg-stock-green-bg px-1.5 py-0.5 text-[11px] font-bold text-stock-green">Ahorra 12%</Text>}<Text className={`min-w-0 text-right text-[14px] font-bold leading-5 ${index === 1 ? 'text-red-institutional' : 'text-text-carbon'}`}>{tier.price}</Text></View>
          <Text className={`text-right text-[11px] font-bold ${index === 1 ? 'text-stock-green' : 'text-text-muted'}`}>{tier.detail}</Text>
        </View>
      </View>
    </View>)}</View>
  </View>;
}

export function ProductUnits({ presentations, selectedId, onSelect, label }: { presentations: Presentation[]; selectedId: string; onSelect: (id: string) => void; label: string }) {
  return <View className={card}><Text variant="display" className="mb-2 text-[18px] font-semibold text-text-carbon">Unidad de Compra</Text><PresentationSelector variant="full" presentations={presentations} selectedId={selectedId} onSelect={onSelect} label={label} /></View>;
}

export function ProductLogistics({ presentations, warehouseName }: { presentations: Presentation[]; warehouseName: string }) {
  const specs: { icon: ProductIconName; title: string; description: string; green?: boolean }[] = [
    { icon: 'box', title: 'Presentaciones', description: presentations.map(presentation => `${presentation.name}${presentation.factor > 1 ? ` (${presentation.factor} piezas)` : ''}`).join(' · ') },
    { icon: 'schedule', title: `Recoge en ${warehouseName}`, description: 'Te lo guardamos en el almacén: recógelo y paga en efectivo antes de la fecha límite.', green: true },
  ];
  return <><View className={card}><View className="mb-3 flex-row items-center gap-2"><ProductIcon name="delivery" color={palette.primary} size={22} /><Text variant="display" className="flex-1 text-[18px] font-semibold text-text-carbon">Presentación y recolección</Text></View><View className="gap-3">{specs.map(spec => <View key={spec.title} className="flex-row items-start gap-3"><View className="h-8 w-8 items-center justify-center rounded-lg bg-surface-container"><ProductIcon name={spec.icon} size={18} color={spec.green ? palette.stockGreen : palette.carbon} /></View><View className="min-w-0 flex-1"><Text className="text-[12px] font-bold text-text-carbon">{spec.title}</Text><Text className={`text-[12px] leading-[18px] ${spec.green ? 'font-medium text-stock-green' : 'text-text-muted'}`}>{spec.description}</Text></View></View>)}</View></View><View className="mb-6 flex-row gap-2 px-4">{[{ icon: 'return' as const, title: 'Cambio por Merma', detail: 'Garantía por rotura', color: palette.primaryContainer }].map(item => <View key={item.title} className="min-w-0 flex-1 flex-row items-center gap-2 rounded-lg bg-surface-container-low p-3"><ProductIcon name={item.icon} color={item.color} /><View className="min-w-0"><Text className="text-[11px] font-bold text-text-carbon">{item.title}</Text><Text className="text-[11px] text-text-muted">{item.detail}</Text></View></View>)}</View></>;
}
