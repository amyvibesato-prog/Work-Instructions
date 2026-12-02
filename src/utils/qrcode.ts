/**
 * Self-contained QR Code SVG generator (Byte mode, ECC Level L, Versions 1..10).
 * Generates a crisp inline SVG or data:image/svg+xml DataURL offline with zero dependencies.
 */

const GF256_EXP = new Uint8Array(512);
const GF256_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF256_EXP[i] = x;
    GF256_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF256_EXP[i] = GF256_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF256_EXP[GF256_LOG[a] + GF256_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF256_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecLen - 1; j++) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecLen - 1] = gfMul(gen[ecLen], factor);
  }
  return rem;
}

interface VersionSpec {
  version: number;
  totalDataBytes: number;
  ecBytesPerBlock: number;
  numBlocksGroup1: number;
  dataBytesGroup1: number;
  numBlocksGroup2: number;
  dataBytesGroup2: number;
  alignment: number[];
}

// ECC Level L specifications for versions 1..10
const VERSION_SPECS_L: VersionSpec[] = [
  { version: 1, totalDataBytes: 19, ecBytesPerBlock: 7, numBlocksGroup1: 1, dataBytesGroup1: 19, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [] },
  { version: 2, totalDataBytes: 34, ecBytesPerBlock: 10, numBlocksGroup1: 1, dataBytesGroup1: 34, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 18] },
  { version: 3, totalDataBytes: 55, ecBytesPerBlock: 15, numBlocksGroup1: 1, dataBytesGroup1: 55, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 22] },
  { version: 4, totalDataBytes: 80, ecBytesPerBlock: 20, numBlocksGroup1: 1, dataBytesGroup1: 80, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 26] },
  { version: 5, totalDataBytes: 108, ecBytesPerBlock: 26, numBlocksGroup1: 1, dataBytesGroup1: 108, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 30] },
  { version: 6, totalDataBytes: 136, ecBytesPerBlock: 18, numBlocksGroup1: 2, dataBytesGroup1: 68, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 34] },
  { version: 7, totalDataBytes: 156, ecBytesPerBlock: 20, numBlocksGroup1: 2, dataBytesGroup1: 78, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 22, 38] },
  { version: 8, totalDataBytes: 194, ecBytesPerBlock: 24, numBlocksGroup1: 2, dataBytesGroup1: 97, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 24, 42] },
  { version: 9, totalDataBytes: 232, ecBytesPerBlock: 30, numBlocksGroup1: 2, dataBytesGroup1: 116, numBlocksGroup2: 0, dataBytesGroup2: 0, alignment: [6, 26, 46] },
  { version: 10, totalDataBytes: 274, ecBytesPerBlock: 18, numBlocksGroup1: 2, dataBytesGroup1: 68, numBlocksGroup2: 2, dataBytesGroup2: 69, alignment: [6, 28, 50] },
];

function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function generateQrMatrix(rawText: string): boolean[][] {
  let bytes = utf8Bytes(rawText);
  // Fit into version 1..10 (max 271 UTF-8 bytes in v10-L)
  if (bytes.length > 270) {
    bytes = bytes.slice(0, 270);
  }

  let spec = VERSION_SPECS_L[VERSION_SPECS_L.length - 1];
  for (const s of VERSION_SPECS_L) {
    const headerBits = s.version <= 9 ? 4 + 8 : 4 + 16;
    const capacity = Math.floor((s.totalDataBytes * 8 - headerBits) / 8);
    if (bytes.length <= capacity) {
      spec = s;
      break;
    }
  }

  const countBits = spec.version <= 9 ? 8 : 16;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator: Byte mode = 0100
  pushBits(0b0100, 4);
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.totalDataBytes * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataWords = new Uint8Array(spec.totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataWords[byteIdx++] = v;
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < spec.totalDataBytes) {
    dataWords[byteIdx++] = padBytes[padIdx % 2];
    padIdx++;
  }

  // Split into blocks and compute Reed-Solomon EC
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < spec.numBlocksGroup1; i++) {
    const block = dataWords.slice(offset, offset + spec.dataBytesGroup1);
    offset += spec.dataBytesGroup1;
    dataBlocks.push(block);
    ecBlocks.push(rsEncode(block, spec.ecBytesPerBlock));
  }
  for (let i = 0; i < spec.numBlocksGroup2; i++) {
    const block = dataWords.slice(offset, offset + spec.dataBytesGroup2);
    offset += spec.dataBytesGroup2;
    dataBlocks.push(block);
    ecBlocks.push(rsEncode(block, spec.ecBytesPerBlock));
  }

  // Interleave data and EC codewords
  const finalBytes: number[] = [];
  const maxDataLen = Math.max(spec.dataBytesGroup1, spec.dataBytesGroup2);
  for (let i = 0; i < maxDataLen; i++) {
    for (const b of dataBlocks) {
      if (i < b.length) finalBytes.push(b[i]);
    }
  }
  for (let i = 0; i < spec.ecBytesPerBlock; i++) {
    for (const b of ecBlocks) {
      if (i < b.length) finalBytes.push(b[i]);
    }
  }

  const size = spec.version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunctionModule = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunctionModule(r, c, inOuter && (inBorder || inInner));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunctionModule(6, i, i % 2 === 0);
    setFunctionModule(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const align = spec.alignment;
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === align.length - 1) ||
        (i === align.length - 1 && j === 0)
      ) {
        continue;
      }
      const cr = align[i];
      const cc = align[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunctionModule(cr + dr, cc + dc, dark);
        }
      }
    }
  }

  // Reserve format information areas & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunctionModule(8, i, false);
      setFunctionModule(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunctionModule(8, size - 1 - i, false);
    setFunctionModule(size - 1 - i, 8, false);
  }
  setFunctionModule(size - 8, 8, true);

  // Place data bits in upward/downward 2-column zig-zag
  let bitIdx = 0;
  const totalBits = finalBytes.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const upward = ((right + 1) & 2) === 0;
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunction[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((finalBytes[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
          bitIdx++;
        }
        // Apply mask 0: (r + c) % 2 === 0
        if ((r + c) % 2 === 0) dark = !dark;
        modules[r][c] = dark;
      }
    }
  }

  // Format information for ECC Level L (01) and Mask 0 (000) -> 0x77c4
  const formatBits = 0x77c4;
  const getFormatBit = (i: number) => ((formatBits >>> i) & 1) !== 0;

  for (let i = 0; i <= 5; i++) setFunctionModule(8, i, getFormatBit(i));
  setFunctionModule(8, 7, getFormatBit(6));
  setFunctionModule(8, 8, getFormatBit(7));
  setFunctionModule(7, 8, getFormatBit(8));
  for (let i = 9; i < 15; i++) setFunctionModule(14 - i, 8, getFormatBit(i));

  for (let i = 0; i < 8; i++) setFunctionModule(8, size - 1 - i, getFormatBit(i));
  for (let i = 8; i < 15; i++) setFunctionModule(size - 15 + i, 8, getFormatBit(i));

  return modules;
}

export function generateQrSvgString(text: string, pixelSize = 96): string {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const quiet = 2;
  const total = n + quiet * 2;
  let pathData = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        pathData += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${pathData}" fill="#0f172a"/></svg>`;
}

export function generateQrDataUrl(text: string, pixelSize = 110): string {
  const svg = generateQrSvgString(text, pixelSize);
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
