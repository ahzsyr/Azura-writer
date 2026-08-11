/// <reference types="vitest" />

declare module 'harfbuzzjs' {
  export class Blob {
    constructor(data: Uint8Array | ArrayBuffer)
  }
  export class Face {
    readonly upem: number
    constructor(blob: Blob, index?: number)
  }
  export class Font {
    constructor(face: Face)
    setScale(x: number, y: number): void
  }
  export class Buffer {
    addText(text: string): void
    guessSegmentProperties(): void
    setDirection(dir: unknown): void
    getGlyphInfos(): Array<{ codepoint: number; cluster: number }>
    getGlyphPositions(): Array<{
      xAdvance: number
      yAdvance: number
      xOffset: number
      yOffset: number
    }>
    clearContents(): void
  }
  export const Direction: { RTL: unknown; LTR: unknown }
  export function shape(font: Font, buffer: Buffer): void
}
