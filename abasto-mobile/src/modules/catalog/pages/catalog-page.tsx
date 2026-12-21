import { palette } from '@/constants/palette';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { CatalogBottomNav, CatalogHeader, CatalogIcon, FloatingCart } from '../components/catalog-chrome';
import { CatalogProducts } from '../components/catalog-products';
import { useCatalog } from '../hooks/use-catalog';

const ALL = 'Todas';

type FiltersProps = { search: string; onSearch: (value: string) => void; categories: string[]; category: string; onCategory: (value: string) => void; activeFilters: number };

function SearchAndFilters({ search, onSearch, categories, category, onCategory, activeFilters }: FiltersProps) {
  return <View className="border-b border-border-warm bg-surface px-4 pb-4 pt-2.5"><View className="flex-row items-center gap-2"><View className="h-10 min-w-0 flex-1 flex-row items-center rounded-xl bg-surface-container px-3"><CatalogIcon name="search" color={palette.muted} size={20} /><TextInput accessibilityLabel="Buscar productos" value={search} onChangeText={onSearch} placeholder="Buscar refrescos, abarrotes, botanas..." placeholderTextColor={palette.muted} className="min-w-0 flex-1 pl-1 text-[13px] text-text-carbon" /><Pressable accessibilityLabel="Escanear código de barras (vista de demostración)"><CatalogIcon name="barcode" color={palette.muted} size={20} /></Pressable></View><Pressable accessibilityLabel="Filtros (vista de demostración)" className="h-10 flex-row items-center gap-1 rounded-xl border border-border-warm bg-surface-container px-3"><CatalogIcon name="tune" size={18} /><Text className="text-[12px] font-bold text-text-carbon">Filtros</Text>{activeFilters > 0 && <View className="h-5 w-5 items-center justify-center rounded-full bg-primary"><Text className="text-[10px] font-extrabold text-white">{activeFilters}</Text></View>}</Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-4 mt-2.5" contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>{categories.map(item => <Pressable key={item} accessibilityLabel={`Categoría ${item}`} accessibilityState={{ selected: item === category }} onPress={() => onCategory(item)} className={`rounded-full py-1.5 ${item === category ? 'bg-primary px-3.5' : 'border border-border-warm bg-surface-container px-3'}`}><Text className={`text-[12px] font-semibold ${item === category ? 'text-white' : 'text-text-carbon'}`}>{item}</Text></Pressable>)}</ScrollView>
  </View>;
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export default function CatalogPage() {
  const params = useLocalSearchParams<{ category?: string }>();
  const { products, warehouse, isPending, error, refetch } = useCatalog();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const categories = [ALL, ...new Set(products.map(product => product.category))];
  const category = selected ?? params.category ?? ALL;
  const query = normalize(search);
  const visible = products.filter(product => (category === ALL || product.category === category) && (!query || normalize(`${product.name} ${product.brand} ${product.category}`).includes(query)));
  const activeFilters = (category === ALL ? 0 : 1) + (query ? 1 : 0);

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}><View className="mx-auto w-full max-w-[640px] flex-1 bg-surface"><CatalogHeader /><SearchAndFilters search={search} onSearch={setSearch} categories={categories} category={category} onCategory={setSelected} activeFilters={activeFilters} /><ScrollView showsVerticalScrollIndicator={false}><View className="flex-row items-center justify-between border-b border-border-warm bg-surface-container-low px-4 pb-2 pt-3"><View className="min-w-0 flex-1 flex-row items-center gap-1.5"><Text className="shrink-0 text-[10px] font-black uppercase tracking-wider text-primary">Catálogo Mayorista</Text><Text className="shrink-0 text-[11px] text-text-muted">·</Text><Text numberOfLines={1} className="min-w-0 shrink text-[11px] font-semibold text-text-muted">{warehouse ? `${warehouse.name} · ` : ''}{visible.length} {visible.length === 1 ? 'producto disponible' : 'productos disponibles'}</Text></View><Pressable accessibilityLabel="Ordenar por Más vendidos (vista de demostración)" className="shrink-0 flex-row items-center"><Text className="text-[12px] font-bold text-text-carbon">Más vendidos</Text><CatalogIcon name="down" size={16} /></Pressable></View><CatalogProducts products={visible} isPending={isPending} error={error} onRetry={() => void refetch()} filtered={activeFilters > 0} /></ScrollView><FloatingCart /><CatalogBottomNav /></View></SafeAreaView>;
}
