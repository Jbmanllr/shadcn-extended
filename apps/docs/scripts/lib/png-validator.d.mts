export function validatePngBuffer(buffer: Buffer): {
  readonly valid: boolean
  readonly width: number
  readonly height: number
  readonly reason: string | null
}
