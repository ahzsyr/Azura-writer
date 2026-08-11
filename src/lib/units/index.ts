/** Branded unit types — never store bare magic numbers in the document model. */

export type Pt = number & { readonly __unit: 'pt' }
export type Mm = number & { readonly __unit: 'mm' }
export type Rad = number & { readonly __unit: 'rad' }
export type Deg = number & { readonly __unit: 'deg' }
export type Opacity = number & { readonly __unit: 'opacity' }
export type Pressure = number & { readonly __unit: 'pressure' }
export type Color = string & { readonly __unit: 'color' }

export function pt(n: number): Pt {
  return n as Pt
}
export function mm(n: number): Mm {
  return n as Mm
}
export function rad(n: number): Rad {
  return n as Rad
}
export function deg(n: number): Deg {
  return n as Deg
}
export function opacity(n: number): Opacity {
  return Math.max(0, Math.min(1, n)) as Opacity
}
export function pressure(n: number): Pressure {
  return Math.max(0, Math.min(1, n)) as Pressure
}
export function color(hex: string): Color {
  return hex as Color
}

const MM_PER_INCH = 25.4
const PT_PER_INCH = 72

export function mmToPt(value: Mm): Pt {
  return pt((value / MM_PER_INCH) * PT_PER_INCH)
}

export function ptToMm(value: Pt): Mm {
  return mm((value / PT_PER_INCH) * MM_PER_INCH)
}

export function degToRad(value: Deg): Rad {
  return rad((value * Math.PI) / 180)
}

export function radToDeg(value: Rad): Deg {
  return deg((value * 180) / Math.PI)
}

/** Convert a length to page units (pt). DPI is used for pixel inputs. */
export function toPageUnits(
  value: number,
  unit: 'pt' | 'mm' | 'px' | 'in',
  pageDpi = 72,
): Pt {
  switch (unit) {
    case 'pt':
      return pt(value)
    case 'mm':
      return mmToPt(mm(value))
    case 'in':
      return pt(value * PT_PER_INCH)
    case 'px':
      return pt((value / pageDpi) * PT_PER_INCH)
  }
}

export {
  PAGE_SIZES,
  PAGE_PRESETS,
  getPagePreset,
  listPresetsByCategory,
  isPageSizeName,
  resolvePagePt,
  listSocialExportResolutions,
  type PageSizeName,
  type PagePreset,
  type PagePresetCategory,
  type PageDims,
  type PageResolveInput,
} from '@/lib/units/pagePresets'
