import { Pressable } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';

const tones = {
  green: { box: 'bg-stock-green', text: 'text-white' },
  red: { box: 'bg-primary', text: 'text-white' },
  light: { box: 'border-2 border-border-warm bg-white', text: 'text-text-carbon' },
};

type Props = { label: string; onPress: () => void; tone: keyof typeof tones; grow?: boolean };

/** The rider's main buttons: 56 px tall, with press feedback. */
export function ActionButton({ label, onPress, tone, grow }: Props) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className={`min-h-[56px] items-center justify-center rounded-xl px-3 active:opacity-80 ${grow ? 'flex-1' : ''} ${tones[tone].box}`}>
    <Text variant="display" className={`text-center text-[16px] font-extrabold ${tones[tone].text}`}>{label}</Text>
  </Pressable>;
}
