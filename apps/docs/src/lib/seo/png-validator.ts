import { crc32 } from "node:zlib"

export {
  OG_HEIGHT,
  OG_MAX_BYTES_PER_IMAGE,
  OG_MAX_TOTAL_BYTES,
  OG_WIDTH,
} from "./og-constants.ts"

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const VALID_BIT_DEPTHS_BY_COLOR_TYPE = new Map([
  [0, new Set([1, 2, 4, 8, 16])],
  [2, new Set([8, 16])],
  [3, new Set([1, 2, 4, 8])],
  [4, new Set([8, 16])],
  [6, new Set([8, 16])],
])

function invalidPng(reason: string) {
  return { valid: false, width: 0, height: 0, reason } as const
}

export function validatePngBuffer(buffer: Buffer) {
  if (!buffer || buffer.byteLength < 8 + 12 + 13 + 12) {
    return invalidPng("truncated PNG buffer")
  }

  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (buffer[i] !== PNG_SIGNATURE[i]) {
      return invalidPng("invalid PNG signature")
    }
  }

  let offset = 8
  let chunkIndex = 0
  let width = 0
  let height = 0
  let hasIdat = false
  let sawIend = false

  while (offset < buffer.byteLength) {
    if (offset + 12 > buffer.byteLength) {
      return invalidPng("truncated chunk header")
    }

    const length = buffer.readUInt32BE(offset)
    // Latin-1 preserves every byte. ASCII would drop the high bit of each one.
    const type = buffer.toString("latin1", offset + 4, offset + 8)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const crcOffset = dataEnd

    if (crcOffset + 4 > buffer.byteLength) {
      return invalidPng(`truncated "${type}" chunk`)
    }

    const expectedCrc = buffer.readUInt32BE(crcOffset)
    const actualCrc = crc32(buffer.subarray(offset + 4, dataEnd))
    if (actualCrc !== expectedCrc) {
      return invalidPng(`CRC32 mismatch in "${type}" chunk`)
    }

    if (chunkIndex === 0) {
      if (type !== "IHDR" || length !== 13) {
        return invalidPng("first PNG chunk must be 13-byte IHDR")
      }
      width = buffer.readUInt32BE(dataStart)
      height = buffer.readUInt32BE(dataStart + 4)
      const bitDepth = buffer[dataStart + 8]
      const colorType = buffer[dataStart + 9]
      const compression = buffer[dataStart + 10]
      const filter = buffer[dataStart + 11]
      const interlace = buffer[dataStart + 12]

      const allowedDepths = VALID_BIT_DEPTHS_BY_COLOR_TYPE.get(colorType)
      if (
        width <= 0 ||
        height <= 0 ||
        !allowedDepths?.has(bitDepth) ||
        compression !== 0 ||
        filter !== 0 ||
        (interlace !== 0 && interlace !== 1)
      ) {
        return invalidPng("invalid IHDR parameters")
      }
    } else if (type === "IDAT") {
      if (length > 0) {
        hasIdat = true
      }
    } else if (type === "IEND") {
      if (length !== 0) {
        return invalidPng("IEND chunk must have zero length")
      }
      sawIend = true
      offset = crcOffset + 4
      break
    }

    offset = crcOffset + 4
    chunkIndex += 1
  }

  if (!hasIdat) {
    return invalidPng("missing IDAT chunk")
  }
  if (!sawIend) {
    return invalidPng("missing IEND chunk")
  }
  if (offset !== buffer.byteLength) {
    return invalidPng("trailing bytes after IEND chunk")
  }

  return { valid: true, width, height, reason: null } as const
}
