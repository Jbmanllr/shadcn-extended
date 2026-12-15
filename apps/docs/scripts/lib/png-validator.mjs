const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const VALID_BIT_DEPTHS_BY_COLOR_TYPE = new Map([
  [0, new Set([1, 2, 4, 8, 16])],
  [2, new Set([8, 16])],
  [3, new Set([1, 2, 4, 8])],
  [4, new Set([8, 16])],
  [6, new Set([8, 16])],
])

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

export function computeCrc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

export function validatePngBuffer(buffer) {
  if (!buffer || buffer.byteLength < 8 + 12 + 13 + 12) {
    return { valid: false, width: 0, height: 0, reason: "truncated PNG buffer" }
  }

  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (buffer[i] !== PNG_SIGNATURE[i]) {
      return {
        valid: false,
        width: 0,
        height: 0,
        reason: "invalid PNG signature",
      }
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
      return {
        valid: false,
        width: 0,
        height: 0,
        reason: "truncated chunk header",
      }
    }

    const length = buffer.readUInt32BE(offset)
    // Latin-1 preserves every byte. ASCII would drop the high bit of each one.
    const type = buffer.toString("latin1", offset + 4, offset + 8)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const crcOffset = dataEnd

    if (crcOffset + 4 > buffer.byteLength) {
      return {
        valid: false,
        width: 0,
        height: 0,
        reason: `truncated "${type}" chunk`,
      }
    }

    const expectedCrc = buffer.readUInt32BE(crcOffset)
    const actualCrc = computeCrc32(buffer.subarray(offset + 4, dataEnd))
    if (actualCrc !== expectedCrc) {
      return {
        valid: false,
        width: 0,
        height: 0,
        reason: `CRC32 mismatch in "${type}" chunk`,
      }
    }

    if (chunkIndex === 0) {
      if (type !== "IHDR" || length !== 13) {
        return {
          valid: false,
          width: 0,
          height: 0,
          reason: "first PNG chunk must be 13-byte IHDR",
        }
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
        return {
          valid: false,
          width: 0,
          height: 0,
          reason: "invalid IHDR parameters",
        }
      }
    } else if (type === "IDAT") {
      if (length > 0) {
        hasIdat = true
      }
    } else if (type === "IEND") {
      if (length !== 0) {
        return {
          valid: false,
          width: 0,
          height: 0,
          reason: "IEND chunk must have zero length",
        }
      }
      sawIend = true
      offset = crcOffset + 4
      break
    }

    offset = crcOffset + 4
    chunkIndex += 1
  }

  if (!hasIdat) {
    return { valid: false, width: 0, height: 0, reason: "missing IDAT chunk" }
  }
  if (!sawIend) {
    return { valid: false, width: 0, height: 0, reason: "missing IEND chunk" }
  }
  if (offset !== buffer.byteLength) {
    return {
      valid: false,
      width: 0,
      height: 0,
      reason: "trailing bytes after IEND chunk",
    }
  }

  return { valid: true, width, height, reason: null }
}
