declare module 'gifenc' {
  export type GifPalette = number[][]

  export function GIFEncoder(opts?: { auto?: boolean }): {
    writeFrame: (
      index: Uint8Array | Uint8ClampedArray,
      width: number,
      height: number,
      opts?: { palette?: GifPalette; delay?: number; repeat?: number },
    ) => void
    finish: () => void
    bytes: () => Uint8Array
    bytesView: () => Uint8Array
  }

  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    opts?: { format?: string },
  ): GifPalette

  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: GifPalette,
    format?: string,
  ): Uint8Array
}
