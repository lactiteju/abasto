import { View } from 'react-native';
import { StateMessage } from '@/components/ui/StateMessage';

type CatalogEmptyProps = { isPending: boolean; error: unknown; onRetry: () => void; filtered: boolean };

/** What the catalog shows in place of the grid: loading, error or no results. */
export function CatalogEmpty({ isPending, error, onRetry, filtered }: CatalogEmptyProps) {
  return <View className="px-4">
    {isPending ? <StateMessage kind="loading" message="Cargando catálogo…" />
      : error ? <StateMessage kind="error" message="No se pudo cargar el catálogo." onRetry={onRetry} />
      : <StateMessage kind="empty" message={filtered ? 'No encontramos productos con esa búsqueda.' : 'Este almacén aún no tiene productos en la tienda.'} />}
  </View>;
}
