import { ActivityIndicator, Pressable, View } from 'react-native';
import { palette } from '@/constants/palette';
import { BrandText as Text } from './brand-text';

type StateMessageProps = {
  kind: 'loading' | 'empty' | 'error';
  message?: string;
  onRetry?: () => void;
  className?: string;
};

const defaults = { loading: 'Cargando…', empty: 'No hay nada por aquí todavía.', error: 'No se pudo cargar. Intenta de nuevo.' };

/** Loading, empty and error blocks in the white-card style used across the screens. */
export function StateMessage({ kind, message, onRetry, className = '' }: StateMessageProps) {
  return <View accessibilityRole={kind === 'error' ? 'alert' : undefined} className={`items-center gap-2 rounded-xl bg-white p-5 ${className}`}>
    {kind === 'loading' && <ActivityIndicator color={palette.primary} />}
    <Text className={`text-center text-[13px] ${kind === 'error' ? 'font-semibold text-error' : 'text-text-muted'}`}>{message ?? defaults[kind]}</Text>
    {kind === 'error' && onRetry && <Pressable accessibilityLabel="Reintentar" onPress={onRetry} className="rounded-lg bg-primary px-4 py-2"><Text className="text-[12px] font-bold text-white">Reintentar</Text></Pressable>}
  </View>;
}
