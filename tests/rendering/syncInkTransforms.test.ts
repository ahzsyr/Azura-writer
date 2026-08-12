import { describe, expect, it } from 'vitest'
import { syncInkGroupTransforms, groupTransform } from '@/lib/rendering/SvgRenderer'

describe('syncInkGroupTransforms', () => {
  it('updates transform on ink group inside HTML-injected SVG', () => {
    const host = document.createElement('div')
    host.innerHTML = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842">
      <g opacity="1">
        <g id="ink-block-1" data-block-id="block-1" data-editor-block="true" transform="translate(0 0)">
          <path d="M0 0 L10 10"/>
        </g>
      </g>
    </svg>`

    const bounds = { x: 120, y: 80, width: 200, height: 60 }
    const bt = { xPt: 40, yPt: 80, scale: 0.5, rotationDeg: -2 }

    syncInkGroupTransforms(host, [{ id: 'block-1', blockTransform: bt }], { 'block-1': bounds }, bounds)

    const el = host.querySelector('[data-block-id="block-1"]') as SVGGElement
    expect(el).toBeTruthy()
    expect(el.getAttribute('transform')).toBe(groupTransform(bt, bounds))
  })
})
