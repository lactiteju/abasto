import type { Branch } from '@abasto/store-contracts';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { BrandText as Text } from '@/components/ui/brand-text';
import { useBranchForm } from '../hooks/use-branch-form';
import { BranchFields } from './branch-fields';
import { BranchPhotoField } from './branch-photo-field';
import { DeleteBranch } from './delete-branch';
import { LocationField } from './location-field';

export function BranchForm({ branch }: { branch: Branch | null }) {
  const form = useBranchForm(branch);
  const busy = form.saving || form.removing;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled showsVerticalScrollIndicator={false}>
        <View className="gap-3 p-4">
          <BranchPhotoField photoUrl={form.photoUrl} onPick={() => void form.pickPhoto()} />
          <BranchFields form={form} />
          <LocationField point={form.point} onFix={form.setPoint} />
          {form.savedId && <DeleteBranch removing={form.removing} disabled={busy} onConfirm={() => void form.remove()} />}
        </View>
      </ScrollView>
      <View className="gap-2 border-t border-border-warm bg-surface px-4 py-3">
        {form.problem && <Text accessibilityRole="alert" className="text-[13px] font-semibold text-error">{form.problem}</Text>}
        <Pressable accessibilityRole="button" accessibilityLabel="Guardar" disabled={busy} onPress={() => void form.save()} className={`h-12 items-center justify-center rounded-full bg-primary active:opacity-80 ${busy ? 'opacity-60' : ''}`}>
          <Text className="text-[15px] font-bold text-white">{form.saving ? 'Guardando…' : 'Guardar'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
