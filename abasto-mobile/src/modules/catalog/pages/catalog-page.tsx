import { palette } from '@/constants/palette';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { BrandText as Text } from '../../../components/ui/brand-text';
import type { StoreCategory } from '@abasto/store-contracts';
import { CategoryIcon } from '@/components/category-icon';
import { ProductGrid } from '@/components/product-grid';
import { SafeAreaView } from '@/components/ui/safe-area-view';
import { CatalogBottomNav, CatalogHeader, CatalogIcon, FloatingCart } from '../components/catalog-chrome';
import { CatalogEmpty } from '../components/catalog-empty';
import { useStorefront } from '../hooks/use-storefront';

const ALL = 'Todas';

type FiltersProps = { search: string; onSearch: (value: string) => void; categories: StoreCategory[]; category: string; onCategory: (value: string) => void; activeFilters: number };

function SearchAndFilters({ search, onSearch, categories, category, onCategory, activeFilters }: FiltersProps) {
  return <View className="border-b border-border-warm bg-surface px-4 pb-4 pt-2.5"><View className="flex-row items-center gap-2"><View className="h-10 min-w-0 flex-1 flex-row items-center rounded-xl bg-surface-container px-3"><CatalogIcon name="search" color={palette.muted} size={20} /><TextInput accessibilityLabel="Buscar productos" value={search} onChangeText={onSearch} placeholder="Buscar refrescos, abarrotes, botanas..." placeholderTextColor={palette.muted} className="min-w-0 flex-1 pl-1 text-[13px] text-text-carbon" /><Pressable accessibilityLabel="Escanear código de barras (vista de demostración)"><CatalogIcon name="barcode" color={palette.muted} size={20} /></Pressable></View><Pressable accessibilityLabel="Filtros (vista de demostración)" className="h-10 flex-row items-center gap-1 rounded-xl border border-border-warm bg-surface-container px-3"><CatalogIcon name="tune" size={18} /><Text className="text-[12px] font-bold text-text-carbon">Filtros</Text>{activeFilters > 0 && <View className="h-5 w-5 items-center justify-center rounded-full bg-primary"><Text className="text-[10px] font-extrabold text-white">{activeFilters}</Text></View>}</Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-4 mt-2.5" contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>{[{ name: ALL, icon: 'other' }, ...categories].map(({ name, icon }) => {
      const selected = name === category;
      return <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Categoría ${name}`} accessibilityState={{ selected }} onPress={() => onCategory(name)} className={`h-9 flex-row items-center gap-1.5 rounded-full border pl-2.5 pr-3.5 ${selected ? 'border-primary bg-primary' : 'border-border-warm bg-white'}`}>
        <CategoryIcon icon={icon} size={18} color={selected ? 'white' : palette.primary} />
        <Text className={`text-[12px] font-semibold ${selected ? 'text-white' : 'text-text-carbon'}`}>{name}</Text>
      </Pressable>;
    })}</ScrollView>
  </View>;
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export default function CatalogPage() {
  const params = useLocalSearchParams<{ category?: string }>();
  const { products, categories, warehouse, isPending, error, refetch } = useStorefront();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const category = selected ?? params.category ?? ALL;
  const query = normalize(search);
  const visible = products.filter(product => (category === ALL || product.category === category) && (!query || normalize(`${product.name} ${product.brand} ${product.category}`).includes(query)));
  const activeFilters = (category === ALL ? 0 : 1) + (query ? 1 : 0);

  const listHeader = <View className="flex-row items-center justify-between gap-2 px-4 pb-3 pt-3.5">
    <Text numberOfLines={1} className="min-w-0 flex-1 text-[12px] text-text-muted">{warehouse ? `${warehouse.name} · ` : ''}{visible.length} {visible.length === 1 ? 'producto' : 'productos'}</Text>
    <Text className="shrink-0 text-[12px] font-semibold text-text-carbon">Más vendidos primero</Text>
  </View>;

  return <SafeAreaView className="flex-1 bg-surface" edges={['top', 'bottom']}>
    <View className="mx-auto w-full max-w-[640px] flex-1 bg-surface">
      <CatalogHeader />
      <SearchAndFilters search={search} onSearch={setSearch} categories={categories} category={category} onCategory={setSelected} activeFilters={activeFilters} />
      <ProductGrid products={visible} header={listHeader} bottomInset={100} empty={<CatalogEmpty isPending={isPending} error={error} onRetry={() => void refetch()} filtered={activeFilters > 0} />} />
      <FloatingCart />
      <CatalogBottomNav />
    </View>
  </SafeAreaView>;
}
