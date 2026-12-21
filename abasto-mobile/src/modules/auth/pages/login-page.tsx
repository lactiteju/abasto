import { meSchema } from '@abasto/store-contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { palette } from '@/constants/palette';
import { BrandText as Text } from '@/components/ui/brand-text';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field } from '@/components/ui/Field';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { useAppConfig } from '@/hooks/use-app-config';
import { apiRequest, errorMessage } from '@/lib/api/client';
import { authClient } from '@/lib/auth-client';
import { queryClient } from '@/lib/query-client';
import { resolveRiderRole } from '@/modules/rider/hooks/use-rider-role';
import { signOut } from '../hooks/use-session';

const wordmark = require('../../../../assets/images/storefront-wordmark.jpg');

const disabledCode = 'ACCOUNT_DISABLED';

export default function LoginPage() {
  const { features } = useAppConfig();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    if (!username.trim() || !password) return setError('Escribe tu usuario y contraseña.');
    setBusy(true);
    setError(null);
    const result = await authClient.signIn.username({ username: username.trim(), password });
    if (result.error) {
      setBusy(false);
      return setError(result.error.code === disabledCode ? 'Tu cuenta no está activa. Comunícate con el almacén.' : result.error.status === 401 || result.error.status === 400 ? 'Usuario o contraseña incorrectos.' : 'No se pudo iniciar sesión. Intenta de nuevo.');
    }
    // Riders get their own view (`rider/me` answers 200). Every other account must be a store customer:
    // staff accounts sign in fine but have no customer behind them.
    try {
      const rider = await queryClient.fetchQuery({ queryKey: ['rider', 'me'], queryFn: resolveRiderRole, staleTime: 0 });
      if (!rider) await queryClient.fetchQuery({ queryKey: ['me'], queryFn: () => apiRequest('me', meSchema), staleTime: 0 });
    } catch (failure) {
      await signOut();
      setError(errorMessage(failure));
    }
    setBusy(false);
  }

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}>
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View className="mx-auto w-full max-w-[640px] gap-5 px-4 pb-8 pt-12">
        <View className="items-center gap-2">
          <Image source={wordmark} resizeMode="contain" style={{ width: 72, height: 72 }} />
          <Text variant="display" className="text-[24px] font-bold text-text-carbon">Abarroteros</Text>
          <Text className="max-w-[280px] text-center text-[14px] text-text-muted">Inicia sesión para apartar tu pedido y recogerlo en el almacén.</Text>
        </View>
        <Card>
          <View className="gap-3">
            <View className="gap-1">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Usuario</Text>
              <Field className="px-3"><TextInput accessibilityLabel="Usuario" autoCapitalize="none" autoCorrect={false} autoComplete="username" value={username} onChangeText={setUsername} placeholder="tu.usuario" placeholderTextColor={palette.muted} className="flex-1 py-3 text-[14px] text-text-carbon" /></Field>
            </View>
            <View className="gap-1">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Contraseña</Text>
              <Field className="px-3"><TextInput accessibilityLabel="Contraseña" secureTextEntry autoCapitalize="none" autoComplete="current-password" value={password} onChangeText={setPassword} onSubmitEditing={submit} placeholder="••••••••" placeholderTextColor={palette.muted} className="flex-1 py-3 text-[14px] text-text-carbon" /></Field>
            </View>
            {error && <Text accessibilityRole="alert" className="text-[12px] font-semibold text-error">{error}</Text>}
            <Button accessibilityLabel="Iniciar sesión" disabled={busy} onPress={submit} className={`rounded-xl py-3.5 ${busy ? 'opacity-60' : ''}`}><Text variant="display" className="text-[16px] font-bold text-white">{busy ? 'Entrando…' : 'Iniciar sesión'}</Text></Button>
          </View>
        </Card>
        <Text className="text-center text-[12px] text-text-muted">Tu cuenta la crea el almacén. Si aún no tienes acceso, comunícate con ellos.</Text>
        {features.selfRegistration && <Pressable accessibilityLabel="Registrar mi negocio" onPress={() => router.push('/registro-negocio')} className="items-center py-2"><Text className="text-[13px] font-bold text-primary">Registrar mi negocio</Text></Pressable>}
      </View>
    </ScrollView>
  </SafeAreaView>;
}
