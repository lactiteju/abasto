import { describe, expect, test } from 'bun:test'
import { isValidElement } from 'react'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { CategoryIconPicker } from '#/modules/catalog/forms/category-icon-picker'
import { CategoryList } from '#/modules/catalog/forms/category-list'

const noop = () => {}
const props = {
  categories: [
    { id: '1', name: 'Lácteos', icon: 'dairy', productCount: 2 },
    { id: '2', name: 'Vacía', icon: 'other', productCount: 0 },
  ],
  busy: false,
  onMove: noop,
  onEdit: noop,
  onAskDelete: noop,
  onDelete: noop,
}
const list = renderToStaticMarkup(<CategoryList {...props} />)

// Server markup disables every button until hydration, so read the elements.
type Props = { children?: ReactNode; disabled?: boolean; 'aria-label'?: string }
function elements(node: ReactNode): Array<Props> {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement<Props>(node)) return []
  return [node.props, ...elements(node.props.children)]
}
const disabled = (name: string) =>
  elements(CategoryList(props)).find((item) => item['aria-label'] === name)
    ?.disabled

describe('CategoryList', () => {
  test('shows counts and explains why a used category cannot be deleted', () => {
    expect(list).toContain('2 productos')
    expect(list).toContain('no se puede eliminar mientras tenga productos')
    expect(disabled('Eliminar Lácteos')).toBe(true)
    expect(disabled('Eliminar Vacía')).toBe(false)
  })

  test('the ends cannot move further', () => {
    expect(disabled('Subir Lácteos')).toBe(true)
    expect(disabled('Bajar Lácteos')).toBe(false)
    expect(disabled('Bajar Vacía')).toBe(true)
  })
})

describe('CategoryIconPicker', () => {
  test('is a named radio group with the current icon checked', () => {
    const html = renderToStaticMarkup(
      <CategoryIconPicker value="dairy" onChange={noop} />,
    )
    expect(html).toContain('role="radiogroup"')
    expect(html).toContain('aria-label="Leche saborizada"')
    expect(html).not.toContain('aria-label="Limpieza"')
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1)
  })
})
