import { describe, expect, it } from 'vitest'
import { groupTransform, groupTransformCss } from '@/lib/rendering/SvgRenderer'

describe('groupTransformCss vs groupTransform', () => {
  const bt = { xPt: 12, yPt: -8, scale: 1.83, rotationDeg: -2 }
  const bounds = { x: 120, y: 80, width: 200, height: 60 }

  it('SVG attribute pivot uses absolute page coordinates', () => {
    const t = groupTransform(bt, bounds)
    expect(t).toContain('translate(220 110)')
    expect(t).toContain('translate(-220 -110)')
  })

  it('CSS overlay pivot uses bounds-local coordinates', () => {
    const t = groupTransformCss(bt, bounds)
    expect(t).toContain('translate(100px, 30px)')
    expect(t).toContain('translate(-100px, -30px)')
    expect(t).not.toContain('220px')
  })

  it('both include translate, rotate, and scale', () => {
    const svg = groupTransform(bt, bounds)
    const css = groupTransformCss(bt, bounds)
    expect(svg).toContain('translate(12 ')
    expect(css).toContain('translate(12px')
    expect(svg).toContain('rotate(-2)')
    expect(css).toContain('rotate(-2deg)')
    expect(svg).toContain('scale(1.83)')
    expect(css).toContain('scale(1.83)')
  })
})
