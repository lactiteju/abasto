import { SymbolView } from 'expo-symbols';
import { Pressable, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';
import { goBack } from '@/lib/navigation';

export function BranchHeader({ title }: { title: string }) {
  return (
    <View className="min-h-16 flex-row items-center gap-1 border-b border-border-warm bg-surface px-2 py-2">
      <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={() => goBack('/cuenta')} className="h-11 w-11 items-center justify-center rounded-full active:opacity-70">
        <SymbolView name={{ ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' }} size={24} tintColor={palette.carbon} />
      </Pressable>
      <Text variant="display" accessibilityRole="header" numberOfLines={1} className="min-w-0 flex-1 text-[18px] font-bold text-text-carbon">{title}</Text>
    </View>
  );
}
