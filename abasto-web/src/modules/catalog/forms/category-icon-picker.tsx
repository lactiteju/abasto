import { Radio, RadioGroup } from '@ui-sdk/react/radio'

import {
  categoryIconOf,
  offeredCategoryIcons,
} from '#/modules/catalog/lib/category-icons'

export function CategoryIconPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (icon: string) => void
}) {
  return (
    <RadioGroup
      aria-label="Icono de la categoría"
      value={value}
      onValueChange={(icon) => icon && onChange(icon)}
      className="grid grid-cols-5 gap-3"
    >
      {offeredCategoryIcons.map((key) => {
        const { label, src } = categoryIconOf(key)
        return (
          <Radio
            key={key}
            value={key}
            aria-label={label}
            title={label}
            className="aspect-square cursor-pointer rounded-[24%] outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#3b2251] data-checked:ring-3 data-checked:ring-[#3b2251] data-checked:ring-offset-2"
          >
            <img src={src} alt="" className="size-full" />
          </Radio>
        )
      })}
    </RadioGroup>
  )
}
