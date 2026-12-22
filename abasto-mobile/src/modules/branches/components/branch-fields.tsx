import { TextInput, View, type TextInputProps } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { palette } from '@/constants/palette';
import { AccountSection } from '@/modules/account/components/account-ui';
import type { useBranchForm } from '../hooks/use-branch-form';

function TextField({ label, multiline, ...input }: TextInputProps & { label: string }) {
  return (
    <View className="gap-1.5">
      <Text className="text-[12px] font-bold text-text-carbon">{label}</Text>
      <TextInput
        placeholderTextColor={palette.muted}
        {...input}
        multiline={multiline}
        accessibilityLabel={label}
        className={`rounded-xl border border-border-warm px-3 py-3 text-[14px] leading-5 text-text-carbon ${multiline ? 'min-h-[68px]' : 'min-h-12'}`}
        style={multiline ? { textAlignVertical: 'top' } : undefined}
      />
    </View>
  );
}

export function BranchFields({ form }: { form: ReturnType<typeof useBranchForm> }) {
  return (
    <AccountSection title="Datos">
      <TextField label="Nombre" value={form.name} onChangeText={form.setName} maxLength={120} />
      <TextField label="Dirección" value={form.address} onChangeText={form.setAddress} maxLength={300} multiline />
      <TextField label="Horario (opcional)" value={form.hours} onChangeText={form.setHours} maxLength={120} placeholder="Ej. lunes a sábado, 7:00 a 21:00" />
    </AccountSection>
  );
}
