import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

/** Scrolling content of the bottom sheet, with the main actions always in view below it. */
export function SheetBody({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return <View className="shrink">
    <ScrollView className="shrink grow-0" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>{children}</ScrollView>
    {footer ? <View className="gap-2 border-t border-border-warm px-4 pb-4 pt-3">{footer}</View> : null}
  </View>;
}
