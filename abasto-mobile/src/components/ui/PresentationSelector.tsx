import { View } from 'react-native';
import { BrandText as Text } from './brand-text';
import { SelectableOption } from './SelectableOption';
import { money, type Presentation } from '@/shared/presentations';

type PresentationSelectorProps = {
  presentations: Presentation[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Product name, used for accessibility labels. */
  label: string;
  /** `compact` for cards and cart lines, `full` shows pieces and price per option. */
  variant?: 'compact' | 'full';
  className?: string;
};

/** Caja / Pieza switch. Selected state follows the current red-on-cream style. */
export function PresentationSelector({ presentations, selectedId, onSelect, label, variant = 'compact', className = '' }: PresentationSelectorProps) {
  const full = variant === 'full';
  return <View accessibilityRole="radiogroup" className={`flex-row ${full ? 'gap-2' : 'gap-1 rounded-lg bg-surface-container p-0.5'} ${className}`}>{presentations.map(presentation => {
    const selected = presentation.id === selectedId;
    const unavailable = presentation.availability === 'Agotado';
    return <SelectableOption key={presentation.id} selected={selected} onPress={() => !unavailable && onSelect(presentation.id)} accessibilityLabel={`${presentation.name} de ${label}${unavailable ? ' (agotado)' : ''}`} className={`min-w-0 flex-1 items-center justify-center ${full ? `rounded-lg p-2.5 ${selected ? 'bg-red-institutional' : 'bg-surface-container-low'}` : `rounded-md py-1.5 ${selected ? 'bg-primary' : ''}`} ${unavailable ? 'opacity-40' : ''}`}>
      <Text className={`text-center font-bold uppercase ${full ? 'text-[12px]' : 'text-[11px]'} ${selected ? 'text-white' : 'text-text-carbon'}`}>{presentation.name}</Text>
      {full && <Text className={`text-center text-[11px] font-medium ${selected ? 'text-white' : 'text-text-muted'}`}>{presentation.factor > 1 ? `× ${presentation.factor} piezas` : '× 1 pieza'}</Text>}
      {full && <Text className={`mt-1 text-[12px] font-semibold ${selected ? 'text-secondary-fixed' : 'text-text-muted'}`}>{money(presentation.priceCents)}</Text>}
    </SelectableOption>;
  })}</View>;
}
