import { categoryIcons } from '@abasto/store-contracts'
import { Radio, RadioGroup } from '@ui-sdk/react/radio'

import { categoryIconOptions } from '#/modules/catalog/lib/category-icons'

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
      className="grid grid-cols-5 gap-2 md:grid-cols-6"
    >
      {categoryIcons.map((key) => {
        const { label, Icon } = categoryIconOptions[key]
        return (
          <Radio
            key={key}
            value={key}
            aria-label={label}
            title={label}
            className="flex aspect-square cursor-pointer items-center justify-center rounded-[10px] border border-[#8f8389] text-[#513f45] outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#3b2251] data-checked:border-[#3b2251] data-checked:bg-[#3b2251] data-checked:text-white"
          >
            <Icon className="size-5" aria-hidden />
          </Radio>
        )
      })}
    </RadioGroup>
  )
}
