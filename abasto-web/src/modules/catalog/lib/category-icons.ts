import {
  AppleIcon,
  BabyIcon,
  BeefIcon,
  BeerIcon,
  CandyIcon,
  CanIcon,
  CitrusIcon,
  CoffeeIcon,
  CroissantIcon,
  CupSodaIcon,
  DessertIcon,
  EggIcon,
  GlassWaterIcon,
  MilkIcon,
  PackageIcon,
  PawPrintIcon,
  PopcornIcon,
  ShoppingBasketIcon,
  ShowerHeadIcon,
  SnowflakeIcon,
  SprayCanIcon,
  TriangleIcon,
  IceCreamBowlIcon,
} from 'lucide-react'
import type { CategoryIcon } from '@abasto/store-contracts'
import type { LucideIcon } from 'lucide-react'

export const categoryIconOptions: Record<
  CategoryIcon,
  { label: string; Icon: LucideIcon }
> = {
  groceries: { label: 'Abarrotes', Icon: ShoppingBasketIcon },
  dairy: { label: 'Lácteos', Icon: DessertIcon },
  milk: { label: 'Leche', Icon: MilkIcon },
  yogurt: { label: 'Yogur', Icon: IceCreamBowlIcon },
  cheese: { label: 'Queso', Icon: TriangleIcon },
  eggs: { label: 'Huevo', Icon: EggIcon },
  beverages: { label: 'Bebidas', Icon: CupSodaIcon },
  water: { label: 'Agua', Icon: GlassWaterIcon },
  juice: { label: 'Jugos', Icon: CitrusIcon },
  coffee: { label: 'Café', Icon: CoffeeIcon },
  beer: { label: 'Cerveza', Icon: BeerIcon },
  snacks: { label: 'Botanas', Icon: PopcornIcon },
  sweets: { label: 'Dulces', Icon: CandyIcon },
  bakery: { label: 'Panadería', Icon: CroissantIcon },
  meat: { label: 'Carnes', Icon: BeefIcon },
  frozen: { label: 'Congelados', Icon: SnowflakeIcon },
  produce: { label: 'Frutas y verduras', Icon: AppleIcon },
  canned: { label: 'Enlatados', Icon: CanIcon },
  cleaning: { label: 'Limpieza', Icon: SprayCanIcon },
  hygiene: { label: 'Higiene', Icon: ShowerHeadIcon },
  baby: { label: 'Bebé', Icon: BabyIcon },
  pets: { label: 'Mascotas', Icon: PawPrintIcon },
  other: { label: 'Otros', Icon: PackageIcon },
}

export const categoryIconOf = (icon: string) =>
  icon in categoryIconOptions
    ? categoryIconOptions[icon as CategoryIcon]
    : categoryIconOptions.other
