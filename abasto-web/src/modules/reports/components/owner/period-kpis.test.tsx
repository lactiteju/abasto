import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { metricsOf } from '#/modules/executive/lib/profitability'
import { PeriodKpis } from '#/modules/reports/components/owner/period-kpis'

const current = metricsOf(1_012_400, 759_300, 8)

const render = (previous: ReturnType<typeof metricsOf>) =>
  renderToStaticMarkup(
    <PeriodKpis
      current={current}
      previous={previous}
      comparedWith="semana anterior"
    />,
  )

describe('PeriodKpis', () => {
  test('each note says the change against the previous period', () => {
    const html = render(metricsOf(1_000_000, 800_000, 10))
    for (const text of ['Ventas', 'Utilidad bruta', 'Margen', 'Tickets']) {
      expect(html).toContain(`>${text}</div>`)
    }
    expect(html).toContain('1.2 %</span> vs. semana anterior')
    expect(html).toContain('5.0 pts</span> vs. semana anterior')
    expect(html).toContain('20 %</span> · promedio\u00a0$1,265.50')
  })

  test('without previous tickets it is said once, instead of a change', () => {
    const html = render(metricsOf(0, 0, 0))
    expect(html.match(/Sin ventas la semana anterior/g)).toHaveLength(1)
    expect(html).toContain('>promedio\u00a0$1,265.50<')
    expect(html).not.toContain('vs.')
  })
})
