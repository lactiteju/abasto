import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';

/** What was just marked, with a short chance to take it back. */
export function UndoBar({ text, onUndo }: { text: string; onUndo: () => void }) {
  return <View accessibilityLiveRegion="polite" className="flex-row items-center gap-3 rounded-2xl bg-text-carbon py-1.5 pl-4 pr-1.5">
    <Text className="flex-1 text-[14px] font-semibold text-white">{text}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Deshacer" onPress={onUndo} className="min-h-[44px] justify-center rounded-xl bg-white px-4 active:opacity-80">
      <Text className="text-[14px] font-bold text-text-carbon">Deshacer</Text>
    </Pressable>
  </View>;
}
