import type { CategoryIcon as CategoryIconKey } from '@abasto/store-contracts';
import { palette } from '@/constants/palette';
import { SymbolView } from 'expo-symbols';

type SymbolName = React.ComponentProps<typeof SymbolView>['name'];

/** Symbol for each icon key a category can have; the key is chosen in abasto-web. */
const icons: Record<CategoryIconKey, SymbolName> = {
  groceries: { ios: 'basket.fill', android: 'shopping_basket', web: 'shopping_basket' },
  dairy: { ios: 'drop.fill', android: 'water_drop', web: 'water_drop' },
  milk: { ios: 'waterbottle.fill', android: 'water_full', web: 'water_full' },
  yogurt: { ios: 'cup.and.saucer.fill', android: 'icecream', web: 'icecream' },
  cheese: { ios: 'triangle.fill', android: 'lunch_dining', web: 'lunch_dining' },
  eggs: { ios: 'oval.fill', android: 'egg', web: 'egg' },
  beverages: { ios: 'takeoutbag.and.cup.and.straw.fill', android: 'local_drink', web: 'local_drink' },
  water: { ios: 'waterbottle', android: 'water_bottle', web: 'water_bottle' },
  juice: { ios: 'wineglass', android: 'local_bar', web: 'local_bar' },
  coffee: { ios: 'mug.fill', android: 'local_cafe', web: 'local_cafe' },
  beer: { ios: 'mug', android: 'sports_bar', web: 'sports_bar' },
  snacks: { ios: 'popcorn.fill', android: 'fastfood', web: 'fastfood' },
  sweets: { ios: 'birthday.cake.fill', android: 'cookie', web: 'cookie' },
  bakery: { ios: 'birthday.cake', android: 'bakery_dining', web: 'bakery_dining' },
  meat: { ios: 'fork.knife', android: 'kebab_dining', web: 'kebab_dining' },
  frozen: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
  produce: { ios: 'carrot.fill', android: 'nutrition', web: 'nutrition' },
  canned: { ios: 'cylinder.fill', android: 'soup_kitchen', web: 'soup_kitchen' },
  cleaning: { ios: 'sparkles', android: 'cleaning_services', web: 'cleaning_services' },
  hygiene: { ios: 'hands.sparkles.fill', android: 'soap', web: 'soap' },
  baby: { ios: 'figure.and.child.holdinghands', android: 'child_care', web: 'child_care' },
  pets: { ios: 'pawprint.fill', android: 'pets', web: 'pets' },
  uhtMilk: { ios: 'waterbottle.fill', android: 'water_full', web: 'water_full' },
  flavoredMilk: { ios: 'takeoutbag.and.cup.and.straw.fill', android: 'local_drink', web: 'local_drink' },
  cream: { ios: 'drop.fill', android: 'water_drop', web: 'water_drop' },
  powderedMilk: { ios: 'cylinder.fill', android: 'water_full', web: 'water_full' },
  drinkableYogurt: { ios: 'waterbottle', android: 'water_bottle', web: 'water_bottle' },
  freshCheese: { ios: 'triangle.fill', android: 'lunch_dining', web: 'lunch_dining' },
  butter: { ios: 'square.fill', android: 'bakery_dining', web: 'bakery_dining' },
  iceCream: { ios: 'snowflake', android: 'icecream', web: 'icecream' },
  dessert: { ios: 'birthday.cake.fill', android: 'cake', web: 'cake' },
  other: { ios: 'square.grid.2x2.fill', android: 'category', web: 'category' },
};

/** A key this version does not know (added later in abasto-web) shows the generic icon. */
export function CategoryIcon({ icon, size = 24, color = palette.primary }: { icon: string; size?: number; color?: string }) {
  return <SymbolView name={icons[icon as CategoryIconKey] ?? icons.other} size={size} tintColor={color} />;
}
