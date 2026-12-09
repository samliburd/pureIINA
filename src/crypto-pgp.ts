// Pure-JS RFC 4880 OpenPGP RSA (SHA-256 / SHA-512) detached signature verifier
// Designed for macOS JavaScriptCore (no Node.js crypto, TextEncoder, or atob).

export const EVERMEET_FINGERPRINT = "20F6EA3E0CFD6B4C53447A73476C4B611A660874";

export interface PGPVerificationParams {
  armoredPublicKey: string;
  signatureBytes: Uint8Array;
  readChunks: (onChunk: (chunk: Uint8Array) => void) => void;
  expectedFingerprint: string;
}

export interface PGPAsyncVerificationParams {
  armoredPublicKey: string;
  signatureBytes: Uint8Array;
  expectedFingerprint: string;
  computeDigest: (hashAlgo: number, trailer: Uint8Array) => Promise<Uint8Array>;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export interface PGPVerificationResult {
  valid: boolean;
  reason?: string;
  keyId?: string;
  fingerprint?: string;
}

interface Hasher {
  update(data: Uint8Array): void;
  digest(): Uint8Array;
}

interface RSAPublicKey {
  fingerprint: string;
  keyId: string;
  rawBody: Uint8Array;
  n: bigint;
  e: bigint;
  byteLength: number;
}

interface ParsedSignature {
  version: number;
  sigType: number;
  pubAlgo: number;
  hashAlgo: number;
  hashedSubpackets: Uint8Array;
  issuerKeyId: string | null;
  issuerFingerprint: string | null;
  left16: [number, number];
  signatureMpi: bigint;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0").toUpperCase();
  }
  return out;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let hex = "0x";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex === "0x" ? 0n : BigInt(hex);
}

function bigIntToPaddedBytes(value: bigint, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let hex = value.toString(16);
  if (hex.length % 2 !== 0) hex = "0" + hex;
  const byteLen = hex.length / 2;
  if (byteLen > length) {
    throw new Error("RSA integer exceeds modulus byte length");
  }
  const offset = length - byteLen;
  for (let i = 0; i < byteLen; i++) {
    out[offset + i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod === 1n) return 0n;
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if ((e & 1n) === 1n) {
      result = (result * b) % mod;
    }
    e >>= 1n;
    if (e > 0n) {
      b = (b * b) % mod;
    }
  }
  return result;
}

const B64_LOOKUP = (() => {
  const table = new Int16Array(256).fill(-1);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (let i = 0; i < chars.length; i++) {
    table[chars.charCodeAt(i)] = i;
  }
  return table;
})();

function decodeBase64(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  let pad = 0;
  if (clean.endsWith("==")) pad = 2;
  else if (clean.endsWith("=")) pad = 1;

  const outLen = Math.floor((clean.length * 3) / 4) - pad;
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_LOOKUP[clean.charCodeAt(i)] ?? 0;
    const b = B64_LOOKUP[clean.charCodeAt(i + 1)] ?? 0;
    const cCode = clean.charCodeAt(i + 2);
    const dCode = clean.charCodeAt(i + 3);
    const c = cCode === 61 ? 0 : (B64_LOOKUP[cCode] ?? 0);
    const d = dCode === 61 ? 0 : (B64_LOOKUP[dCode] ?? 0);

    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (outIdx < outLen) out[outIdx++] = (triple >>> 16) & 0xff;
    if (outIdx < outLen) out[outIdx++] = (triple >>> 8) & 0xff;
    if (outIdx < outLen) out[outIdx++] = triple & 0xff;
  }
  return out;
}

function parseAsciiArmor(text: string): Uint8Array {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let inBlock = false;
  let pastHeaders = false;
  const b64Parts: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!inBlock) {
      if (line.startsWith("-----BEGIN PGP ")) {
        inBlock = true;
      }
      continue;
    }
    if (!pastHeaders) {
      if (line === "") {
        pastHeaders = true;
      }
      continue;
    }
    if (line.startsWith("-----END PGP ")) {
      break;
    }
    if (line.startsWith("=")) {
      // CRC24 checksum line
      continue;
    }
    if (line.length > 0) {
      b64Parts.push(line);
    }
  }

  if (b64Parts.length === 0) {
    throw new Error("No ASCII-armored PGP payload found");
  }
  return decodeBase64(b64Parts.join(""));
}

// --- SHA-1 (used only for RFC 4880 v4 key fingerprint calculation) ---
function sha1(data: Uint8Array): Uint8Array {
  const len = data.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(data, 0);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Int32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getInt32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i++) {
      let f = 0;
      let k = 0;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return out;
}

// --- Streaming SHA-256 ---
const SHA256_K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

class Sha256Hasher implements Hasher {
  private state = new Int32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  private block = new Uint8Array(64);
  private blockPos = 0;
  private totalBytes = 0;
  private w = new Int32Array(64);

  update(data: Uint8Array): void {
    this.totalBytes += data.length;
    let i = 0;
    if (this.blockPos > 0) {
      const take = Math.min(64 - this.blockPos, data.length);
      this.block.set(data.subarray(0, take), this.blockPos);
      this.blockPos += take;
      i += take;
      if (this.blockPos === 64) {
        this.compress(this.block, 0);
        this.blockPos = 0;
      }
    }
    while (i + 64 <= data.length) {
      this.compress(data, i);
      i += 64;
    }
    if (i < data.length) {
      const rem = data.length - i;
      this.block.set(data.subarray(i), 0);
      this.blockPos = rem;
    }
  }

  private compress(src: Uint8Array, offset: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++) {
      const idx = offset + i * 4;
      w[i] = (src[idx] << 24) | (src[idx + 1] << 16) | (src[idx + 2] << 8) | src[idx + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    let a = this.state[0];
    let b = this.state[1];
    let c = this.state[2];
    let d = this.state[3];
    let e = this.state[4];
    let f = this.state[5];
    let g = this.state[6];
    let h = this.state[7];

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    this.state[0] = (this.state[0] + a) | 0;
    this.state[1] = (this.state[1] + b) | 0;
    this.state[2] = (this.state[2] + c) | 0;
    this.state[3] = (this.state[3] + d) | 0;
    this.state[4] = (this.state[4] + e) | 0;
    this.state[5] = (this.state[5] + f) | 0;
    this.state[6] = (this.state[6] + g) | 0;
    this.state[7] = (this.state[7] + h) | 0;
  }

  digest(): Uint8Array {
    const bitLen = this.totalBytes * 8;
    const pad = new Uint8Array(this.blockPos < 56 ? 64 - this.blockPos : 128 - this.blockPos);
    pad[0] = 0x80;
    const view = new DataView(pad.buffer);
    view.setUint32(pad.length - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(pad.length - 4, bitLen >>> 0, false);
    this.update(pad);

    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) {
      outView.setInt32(i * 4, this.state[i], false);
    }
    return out;
  }
}

// --- Streaming SHA-512 (32-bit hi/lo pairs for fast JavaScriptCore throughput) ---
const SHA512_K_HI = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  0xca273ece, 0xd186b8c7, 0xeada7dd6, 0xf57d4f7f, 0x06f067aa, 0x0a637dc5, 0x113f9804, 0x1b710b35,
  0x28db77f5, 0x32caab7b, 0x3c9ebe0a, 0x431d67c4, 0x4cc5d4be, 0x597f299c, 0x5fcb6fab, 0x6c44198c,
]);

const SHA512_K_LO = new Int32Array([
  0xd728ae22, 0x23ef65cd, 0xec4d3b2f, 0x8189dbbc, 0xf348b538, 0xb605d019, 0xaf194f9b, 0xda6d8118,
  0xa3030242, 0x45706fbe, 0x4ee4b28c, 0xd5ffb4e2, 0xf27b896f, 0x3b1696b1, 0x25c71235, 0xcf692694,
  0x9ef14ad2, 0x384f25e3, 0x8b8cd5b5, 0x77ac9c65, 0x592b0275, 0x6ea6e483, 0xbd41fbd4, 0x831153b5,
  0xee66dfab, 0x2db43210, 0x98fb213f, 0xbeef0ee4, 0x3da88fc2, 0x930aa725, 0xe003826f, 0x0a0e6e70,
  0x46d22ffc, 0x5c26c926, 0x5ac42aed, 0x9d95b3df, 0x8baf63de, 0x3c77b2a8, 0x47edaee6, 0x1482353b,
  0x4cf10364, 0xbc423001, 0xd0f89791, 0x0654be30, 0xd6ef5218, 0x5565a910, 0x5771202a, 0x32bbd1b8,
  0xb8d2d0c8, 0x5141ab53, 0xdf8eeb99, 0xe19b48a8, 0xc5c95a63, 0xe3418acb, 0x7763e373, 0xd6b2b8a3,
  0x5defb2fc, 0x43172f60, 0xa1f0ab72, 0x1a6439ec, 0x23631e28, 0xde82bde9, 0xb2c67915, 0xe372532b,
  0xea26619c, 0x21c0c207, 0xcde0eb1e, 0xee6ed178, 0x72176fba, 0xa2c898a6, 0xbef90dae, 0x131c471b,
  0x23047d84, 0x40c72493, 0x15c9bebc, 0x9c100d4c, 0xcb3e42b6, 0xfc657e2a, 0x3ad6faec, 0x4a475817,
]);

class Sha512Hasher implements Hasher {
  private hHi = new Int32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  private hLo = new Int32Array([
    0xf3bcc908, 0x84caa73b, 0xfe94f82b, 0x5f1d36f1,
    0xade682d1, 0x2b3e6c1f, 0xfb41bd6b, 0x137e2179,
  ]);
  private block = new Uint8Array(128);
  private blockPos = 0;
  private totalBytes = 0;
  private wHi = new Int32Array(80);
  private wLo = new Int32Array(80);

  update(data: Uint8Array): void {
    this.totalBytes += data.length;
    let i = 0;
    if (this.blockPos > 0) {
      const take = Math.min(128 - this.blockPos, data.length);
      this.block.set(data.subarray(0, take), this.blockPos);
      this.blockPos += take;
      i += take;
      if (this.blockPos === 128) {
        this.compress(this.block, 0);
        this.blockPos = 0;
      }
    }
    while (i + 128 <= data.length) {
      this.compress(data, i);
      i += 128;
    }
    if (i < data.length) {
      const rem = data.length - i;
      this.block.set(data.subarray(i), 0);
      this.blockPos = rem;
    }
  }

  private compress(src: Uint8Array, offset: number): void {
    const wHi = this.wHi;
    const wLo = this.wLo;

    for (let i = 0; i < 16; i++) {
      const idx = offset + i * 8;
      wHi[i] = (src[idx] << 24) | (src[idx + 1] << 16) | (src[idx + 2] << 8) | src[idx + 3];
      wLo[i] = (src[idx + 4] << 24) | (src[idx + 5] << 16) | (src[idx + 6] << 8) | src[idx + 7];
    }

    for (let i = 16; i < 80; i++) {
      // s0 = rotr(w[i-15], 1) ^ rotr(w[i-15], 8) ^ (w[i-15] >>> 7)
      const xHi = wHi[i - 15];
      const xLo = wLo[i - 15];
      const s0Hi = ((xHi >>> 1) | (xLo << 31)) ^ ((xHi >>> 8) | (xLo << 24)) ^ (xHi >>> 7);
      const s0Lo = ((xLo >>> 1) | (xHi << 31)) ^ ((xLo >>> 8) | (xHi << 24)) ^ ((xLo >>> 7) | (xHi << 25));

      // s1 = rotr(w[i-2], 19) ^ rotr(w[i-2], 61) ^ (w[i-2] >>> 6)
      const yHi = wHi[i - 2];
      const yLo = wLo[i - 2];
      const s1Hi = ((yHi >>> 19) | (yLo << 13)) ^ ((yLo >>> 29) | (yHi << 3)) ^ (yHi >>> 6);
      const s1Lo = ((yLo >>> 19) | (yHi << 13)) ^ ((yHi >>> 29) | (yLo << 3)) ^ ((yLo >>> 6) | (yHi << 26));

      // w[i] = w[i-16] + s0 + w[i-7] + s1
      const aLo = (wLo[i - 16] >>> 0) + (s0Lo >>> 0);
      const bLo = (aLo >>> 0) + (wLo[i - 7] >>> 0);
      const cLo = (bLo >>> 0) + (s1Lo >>> 0);
      const carry =
        (aLo >= 0x100000000 ? 1 : 0) +
        (bLo >= 0x100000000 ? 1 : 0) +
        (cLo >= 0x100000000 ? 1 : 0);

      wLo[i] = cLo | 0;
      wHi[i] = (wHi[i - 16] + s0Hi + wHi[i - 7] + s1Hi + carry) | 0;
    }

    let aHi = this.hHi[0], aLo = this.hLo[0];
    let bHi = this.hHi[1], bLo = this.hLo[1];
    let cHi = this.hHi[2], cLo = this.hLo[2];
    let dHi = this.hHi[3], dLo = this.hLo[3];
    let eHi = this.hHi[4], eLo = this.hLo[4];
    let fHi = this.hHi[5], fLo = this.hLo[5];
    let gHi = this.hHi[6], gLo = this.hLo[6];
    let hHi = this.hHi[7], hLo = this.hLo[7];

    for (let i = 0; i < 80; i++) {
      // S1 = rotr(e, 14) ^ rotr(e, 18) ^ rotr(e, 41)
      const S1Hi = ((eHi >>> 14) | (eLo << 18)) ^ ((eHi >>> 18) | (eLo << 14)) ^ ((eLo >>> 9) | (eHi << 23));
      const S1Lo = ((eLo >>> 14) | (eHi << 18)) ^ ((eLo >>> 18) | (eHi << 14)) ^ ((eHi >>> 9) | (eLo << 23));

      const chHi = (eHi & fHi) ^ (~eHi & gHi);
      const chLo = (eLo & fLo) ^ (~eLo & gLo);

      // temp1 = h + S1 + ch + K[i] + w[i]
      const t1a = (hLo >>> 0) + (S1Lo >>> 0);
      const t1b = (t1a >>> 0) + (chLo >>> 0);
      const t1c = (t1b >>> 0) + (SHA512_K_LO[i] >>> 0);
      const t1d = (t1c >>> 0) + (wLo[i] >>> 0);
      const carry1 =
        (t1a >= 0x100000000 ? 1 : 0) +
        (t1b >= 0x100000000 ? 1 : 0) +
        (t1c >= 0x100000000 ? 1 : 0) +
        (t1d >= 0x100000000 ? 1 : 0);
      const temp1Lo = t1d | 0;
      const temp1Hi = (hHi + S1Hi + chHi + SHA512_K_HI[i] + wHi[i] + carry1) | 0;

      // S0 = rotr(a, 28) ^ rotr(a, 34) ^ rotr(a, 39)
      const S0Hi = ((aHi >>> 28) | (aLo << 4)) ^ ((aLo >>> 2) | (aHi << 30)) ^ ((aLo >>> 7) | (aHi << 25));
      const S0Lo = ((aLo >>> 28) | (aHi << 4)) ^ ((aHi >>> 2) | (aLo << 30)) ^ ((aHi >>> 7) | (aLo << 25));

      const majHi = (aHi & bHi) ^ (aHi & cHi) ^ (bHi & cHi);
      const majLo = (aLo & bLo) ^ (aLo & cLo) ^ (bLo & cLo);

      const t2a = (S0Lo >>> 0) + (majLo >>> 0);
      const temp2Lo = t2a | 0;
      const temp2Hi = (S0Hi + majHi + (t2a >= 0x100000000 ? 1 : 0)) | 0;

      hHi = gHi; hLo = gLo;
      gHi = fHi; gLo = fLo;
      fHi = eHi; fLo = eLo;

      const eSumLo = (dLo >>> 0) + (temp1Lo >>> 0);
      eLo = eSumLo | 0;
      eHi = (dHi + temp1Hi + (eSumLo >= 0x100000000 ? 1 : 0)) | 0;

      dHi = cHi; dLo = cLo;
      cHi = bHi; cLo = bLo;
      bHi = aHi; bLo = aLo;

      const aSumLo = (temp1Lo >>> 0) + (temp2Lo >>> 0);
      aLo = aSumLo | 0;
      aHi = (temp1Hi + temp2Hi + (aSumLo >= 0x100000000 ? 1 : 0)) | 0;
    }

    const addLo0 = (this.hLo[0] >>> 0) + (aLo >>> 0);
    this.hLo[0] = addLo0 | 0;
    this.hHi[0] = (this.hHi[0] + aHi + (addLo0 >= 0x100000000 ? 1 : 0)) | 0;
    const addLo1 = (this.hLo[1] >>> 0) + (bLo >>> 0);
    this.hLo[1] = addLo1 | 0;
    this.hHi[1] = (this.hHi[1] + bHi + (addLo1 >= 0x100000000 ? 1 : 0)) | 0;
    const addLo2 = (this.hLo[2] >>> 0) + (cLo >>> 0);
    this.hLo[2] = addLo2 | 0;
    this.hHi[2] = (this.hHi[2] + cHi + (addLo2 >= 0x100000000 ? 1 : 0)) | 0;
    const addLo3 = (this.hLo[3] >>> 0) + (dLo >>> 0);
    this.hLo[3] = addLo3 | 0;
    this.hHi[3] = (this.hHi[3] + dHi + (addLo3 >= 0x100000000 ? 1 : 0)) | 0;
    const addLo4 = (this.hLo[4] >>> 0) + (eLo >>> 0);
    this.hLo[4] = addLo4 | 0;
    this.hHi[4] = (this.hHi[4] + eHi + (addLo4 >= 0x100000000 ? 1 : 0)) | 0;
    const addLo5 = (this.hLo[5] >>> 0) + (fLo >>> 0);
    this.hLo[5] = addLo5 | 0;
    this.hHi[5] = (this.hHi[5] + fHi + (addLo5 >= 0x100000000 ? 1 : 0)) | 0;
    const addLo6 = (this.hLo[6] >>> 0) + (gLo >>> 0);
    this.hLo[6] = addLo6 | 0;
    this.hHi[6] = (this.hHi[6] + gHi + (addLo6 >= 0x100000000 ? 1 : 0)) | 0;
    const addLo7 = (this.hLo[7] >>> 0) + (hLo >>> 0);
    this.hLo[7] = addLo7 | 0;
    this.hHi[7] = (this.hHi[7] + hHi + (addLo7 >= 0x100000000 ? 1 : 0)) | 0;
  }

  digest(): Uint8Array {
    const bitLen = this.totalBytes * 8;
    const padLen = this.blockPos < 112 ? 128 - this.blockPos : 256 - this.blockPos;
    const pad = new Uint8Array(padLen);
    pad[0] = 0x80;
    const view = new DataView(pad.buffer);
    view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(padLen - 4, bitLen >>> 0, false);
    this.update(pad);

    const out = new Uint8Array(64);
    const outView = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) {
      outView.setInt32(i * 8, this.hHi[i], false);
      outView.setInt32(i * 8 + 4, this.hLo[i], false);
    }
    return out;
  }
}

function createHasher(hashAlgo: number): Hasher {
  if (hashAlgo === 8) return new Sha256Hasher();
  if (hashAlgo === 10) return new Sha512Hasher();
  throw new Error(`Unsupported OpenPGP hash algorithm ID: ${hashAlgo}`);
}

const DIGEST_INFO_PREFIX: Record<number, number[]> = {
  // SHA-256: 30 31 30 0d 06 09 60 86 48 01 65 03 04 02 01 05 00 04 20
  8: [0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01, 0x05, 0x00, 0x04, 0x20],
  // SHA-512: 30 51 30 0d 06 09 60 86 48 01 65 03 04 02 03 05 00 04 40
  10: [0x30, 0x51, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x03, 0x05, 0x00, 0x04, 0x40],
};

// --- OpenPGP Packet Parsing ---
interface RawPacket {
  tag: number;
  body: Uint8Array;
}

function parsePackets(data: Uint8Array): RawPacket[] {
  const packets: RawPacket[] = [];
  let pos = 0;

  while (pos < data.length) {
    const header = data[pos++];
    if ((header & 0x80) === 0) {
      throw new Error("Invalid OpenPGP packet header bit");
    }

    let tag = 0;
    let bodyLen = 0;

    if ((header & 0x40) !== 0) {
      // New packet format
      tag = header & 0x3f;
      const first = data[pos++];
      if (first < 192) {
        bodyLen = first;
      } else if (first < 224) {
        const second = data[pos++];
        bodyLen = ((first - 192) << 8) + second + 192;
      } else if (first === 255) {
        bodyLen =
          ((data[pos] << 24) | (data[pos + 1] << 16) | (data[pos + 2] << 8) | data[pos + 3]) >>> 0;
        pos += 4;
      } else {
        throw new Error("Partial OpenPGP packet lengths are not supported");
      }
    } else {
      // Old packet format
      tag = (header >> 2) & 0x0f;
      const lenType = header & 0x03;
      if (lenType === 0) {
        bodyLen = data[pos++];
      } else if (lenType === 1) {
        bodyLen = (data[pos] << 8) | data[pos + 1];
        pos += 2;
      } else if (lenType === 2) {
        bodyLen =
          ((data[pos] << 24) | (data[pos + 1] << 16) | (data[pos + 2] << 8) | data[pos + 3]) >>> 0;
        pos += 4;
      } else {
        bodyLen = data.length - pos;
      }
    }

    if (pos + bodyLen > data.length) {
      throw new Error("Truncated OpenPGP packet");
    }
    packets.push({ tag, body: data.subarray(pos, pos + bodyLen) });
    pos += bodyLen;
  }

  return packets;
}

function readMPI(data: Uint8Array, offset: number): { value: bigint; nextOffset: number } {
  if (offset + 2 > data.length) {
    throw new Error("Truncated OpenPGP MPI length");
  }
  const bitLen = (data[offset] << 8) | data[offset + 1];
  const byteLen = Math.ceil(bitLen / 8);
  const start = offset + 2;
  const end = start + byteLen;
  if (end > data.length) {
    throw new Error("Truncated OpenPGP MPI payload");
  }
  return {
    value: bytesToBigInt(data.subarray(start, end)),
    nextOffset: end,
  };
}

function parseRSAPublicKey(body: Uint8Array): RSAPublicKey {
  const version = body[0];
  if (version !== 4) {
    throw new Error(`Unsupported OpenPGP key version: ${version}`);
  }
  const algo = body[5];
  if (algo !== 1 && algo !== 2 && algo !== 3) {
    throw new Error(`Unsupported OpenPGP key algorithm: ${algo}`);
  }

  const nMpi = readMPI(body, 6);
  const eMpi = readMPI(body, nMpi.nextOffset);

  const fpInput = new Uint8Array(3 + body.length);
  fpInput[0] = 0x99;
  fpInput[1] = (body.length >> 8) & 0xff;
  fpInput[2] = body.length & 0xff;
  fpInput.set(body, 3);

  const fpBytes = sha1(fpInput);
  const fingerprint = bytesToHex(fpBytes);
  const keyId = fingerprint.slice(-16);

  return {
    fingerprint,
    keyId,
    rawBody: body,
    n: nMpi.value,
    e: eMpi.value,
    byteLength: Math.ceil(nMpi.value.toString(2).length / 8),
  };
}

function parseSubpackets(
  subdata: Uint8Array,
  out: { issuerKeyId: string | null; issuerFingerprint: string | null }
): void {
  let pos = 0;
  while (pos < subdata.length) {
    let subLen = 0;
    const first = subdata[pos++];
    if (first < 192) {
      subLen = first;
    } else if (first < 255) {
      const second = subdata[pos++];
      subLen = ((first - 192) << 8) + second + 192;
    } else {
      subLen =
        ((subdata[pos] << 24) |
          (subdata[pos + 1] << 16) |
          (subdata[pos + 2] << 8) |
          subdata[pos + 3]) >>>
        0;
      pos += 4;
    }

    if (subLen < 1 || pos + subLen > subdata.length) break;
    const subType = subdata[pos] & 0x7f;
    const payload = subdata.subarray(pos + 1, pos + subLen);

    if (subType === 16 && payload.length === 8) {
      out.issuerKeyId = bytesToHex(payload);
    } else if (subType === 33 && payload.length >= 21 && payload[0] === 4) {
      out.issuerFingerprint = bytesToHex(payload.subarray(1, 21));
    }

    pos += subLen;
  }
}

function parseSignaturePacket(body: Uint8Array): ParsedSignature {
  const version = body[0];
  if (version !== 4) {
    throw new Error(`Unsupported OpenPGP signature version: ${version}`);
  }
  const sigType = body[1];
  const pubAlgo = body[2];
  const hashAlgo = body[3];
  const hashedLen = (body[4] << 8) | body[5];
  const hashedStart = 6;
  const hashedEnd = hashedStart + hashedLen;
  const hashedSubpackets = body.subarray(hashedStart, hashedEnd);

  const unhashedLen = (body[hashedEnd] << 8) | body[hashedEnd + 1];
  const unhashedStart = hashedEnd + 2;
  const unhashedEnd = unhashedStart + unhashedLen;
  const unhashedSubpackets = body.subarray(unhashedStart, unhashedEnd);

  const issuerInfo = {
    issuerKeyId: null as string | null,
    issuerFingerprint: null as string | null,
  };
  parseSubpackets(hashedSubpackets, issuerInfo);
  parseSubpackets(unhashedSubpackets, issuerInfo);

  const left16: [number, number] = [body[unhashedEnd], body[unhashedEnd + 1]];
  const sigMpi = readMPI(body, unhashedEnd + 2);

  return {
    version,
    sigType,
    pubAlgo,
    hashAlgo,
    hashedSubpackets,
    issuerKeyId: issuerInfo.issuerKeyId,
    issuerFingerprint: issuerInfo.issuerFingerprint,
    left16,
    signatureMpi: sigMpi.value,
  };
}

function verifyRSAPKCS1(key: RSAPublicKey, sig: ParsedSignature, digest: Uint8Array): boolean {
  if (sig.pubAlgo !== 1 && sig.pubAlgo !== 3) {
    throw new Error(`Unsupported signature public-key algorithm: ${sig.pubAlgo}`);
  }
  if (digest[0] !== sig.left16[0] || digest[1] !== sig.left16[1]) {
    return false;
  }
  const prefix = DIGEST_INFO_PREFIX[sig.hashAlgo];
  if (!prefix) {
    throw new Error(`Unsupported DigestInfo for hash algorithm: ${sig.hashAlgo}`);
  }

  const m = modPow(sig.signatureMpi, key.e, key.n);
  const em = bigIntToPaddedBytes(m, key.byteLength);

  const tLen = prefix.length + digest.length;
  if (em.length < tLen + 11) {
    return false;
  }
  if (em[0] !== 0x00 || em[1] !== 0x01) {
    return false;
  }

  const psEnd = em.length - tLen - 1;
  for (let i = 2; i < psEnd; i++) {
    if (em[i] !== 0xff) {
      return false;
    }
  }
  if (em[psEnd] !== 0x00) {
    return false;
  }

  const tOffset = psEnd + 1;
  for (let i = 0; i < prefix.length; i++) {
    if (em[tOffset + i] !== prefix[i]) {
      return false;
    }
  }
  for (let i = 0; i < digest.length; i++) {
    if (em[tOffset + prefix.length + i] !== digest[i]) {
      return false;
    }
  }

  return true;
}

function buildV4SignatureTrailer(sig: ParsedSignature): Uint8Array {
  const headerLen = 6 + sig.hashedSubpackets.length;
  const trailer = new Uint8Array(headerLen + 6);
  trailer[0] = 4;
  trailer[1] = sig.sigType;
  trailer[2] = sig.pubAlgo;
  trailer[3] = sig.hashAlgo;
  trailer[4] = (sig.hashedSubpackets.length >> 8) & 0xff;
  trailer[5] = sig.hashedSubpackets.length & 0xff;
  trailer.set(sig.hashedSubpackets, 6);

  trailer[headerLen] = 0x04;
  trailer[headerLen + 1] = 0xff;
  trailer[headerLen + 2] = (headerLen >>> 24) & 0xff;
  trailer[headerLen + 3] = (headerLen >>> 16) & 0xff;
  trailer[headerLen + 4] = (headerLen >>> 8) & 0xff;
  trailer[headerLen + 5] = headerLen & 0xff;
  return trailer;
}

function appendV4SignatureTrailer(hasher: Hasher, sig: ParsedSignature): void {
  hasher.update(buildV4SignatureTrailer(sig));
}

function verifySubkeyBinding(primaryKey: RSAPublicKey, subkey: RSAPublicKey, bindingSig: ParsedSignature): boolean {
  const hasher = createHasher(bindingSig.hashAlgo);
  const hashKey = (keyBody: Uint8Array) => {
    hasher.update(new Uint8Array([0x99, (keyBody.length >> 8) & 0xff, keyBody.length & 0xff]));
    hasher.update(keyBody);
  };
  hashKey(primaryKey.rawBody);
  hashKey(subkey.rawBody);
  appendV4SignatureTrailer(hasher, bindingSig);
  return verifyRSAPKCS1(primaryKey, bindingSig, hasher.digest());
}

function sigMatchesKey(sig: ParsedSignature, key: RSAPublicKey): boolean {
  if (sig.issuerFingerprint && sig.issuerFingerprint === key.fingerprint) {
    return true;
  }
  if (sig.issuerKeyId && sig.issuerKeyId === key.keyId) {
    return true;
  }
  return false;
}

function prepareDetachedVerification(
  armoredPublicKey: string,
  signatureBytes: Uint8Array,
  expectedFingerprint: string
):
  | { error: PGPVerificationResult }
  | { signingKey: RSAPublicKey; detachedSig: ParsedSignature; trailer: Uint8Array } {
  const expectedFp = expectedFingerprint.replace(/\s+/g, "").toUpperCase();
  const keyBytes = parseAsciiArmor(armoredPublicKey);
  const keyPackets = parsePackets(keyBytes);

  let primaryKey: RSAPublicKey | null = null;
  const verifiedKeys: RSAPublicKey[] = [];
  let currentSubkey: RSAPublicKey | null = null;

  for (const pkt of keyPackets) {
    if (pkt.tag === 6) {
      primaryKey = parseRSAPublicKey(pkt.body);
      if (primaryKey.fingerprint !== expectedFp) {
        return {
          error: {
            valid: false,
            reason: `Public key fingerprint mismatch (${primaryKey.fingerprint} !== ${expectedFp})`,
          },
        };
      }
      verifiedKeys.push(primaryKey);
    } else if (pkt.tag === 14) {
      currentSubkey = parseRSAPublicKey(pkt.body);
    } else if (pkt.tag === 2 && primaryKey) {
      const sig = parseSignaturePacket(pkt.body);
      if (sig.sigType === 0x20 || sig.sigType === 0x28) {
        return { error: { valid: false, reason: "PGP key or subkey has been revoked" } };
      }
      if (sig.sigType === 0x18 && currentSubkey) {
        if (verifySubkeyBinding(primaryKey, currentSubkey, sig)) {
          verifiedKeys.push(currentSubkey);
        }
        currentSubkey = null;
      }
    }
  }

  if (!primaryKey) {
    return { error: { valid: false, reason: "No primary public key found in armored key block" } };
  }

  let sigPacketBytes = signatureBytes;
  if (sigPacketBytes.length > 10 && sigPacketBytes[0] === 0x2d && sigPacketBytes[1] === 0x2d) {
    let text = "";
    for (let i = 0; i < sigPacketBytes.length; i++) {
      text += String.fromCharCode(sigPacketBytes[i]);
    }
    sigPacketBytes = parseAsciiArmor(text);
  }

  const sigPackets = parsePackets(sigPacketBytes);
  const sigPkt = sigPackets.find((p) => p.tag === 2);
  if (!sigPkt) {
    return { error: { valid: false, reason: "No OpenPGP signature packet found" } };
  }

  const detachedSig = parseSignaturePacket(sigPkt.body);
  if (detachedSig.sigType !== 0x00) {
    return {
      error: { valid: false, reason: `Unexpected signature class: 0x${detachedSig.sigType.toString(16)}` },
    };
  }

  const signingKey = verifiedKeys.find((k) => sigMatchesKey(detachedSig, k));
  if (!signingKey) {
    return {
      error: {
        valid: false,
        reason: `Signature issuer (${detachedSig.issuerFingerprint || detachedSig.issuerKeyId || "unknown"}) does not match verified Evermeet keys`,
      },
    };
  }

  return {
    signingKey,
    detachedSig,
    trailer: buildV4SignatureTrailer(detachedSig),
  };
}

function finalizeDetachedVerification(
  signingKey: RSAPublicKey,
  detachedSig: ParsedSignature,
  digest: Uint8Array
): PGPVerificationResult {
  const valid = verifyRSAPKCS1(signingKey, detachedSig, digest);
  if (!valid) {
    return {
      valid: false,
      reason: "RSA signature verification failed against downloaded FFmpeg archive",
      keyId: signingKey.keyId,
      fingerprint: signingKey.fingerprint,
    };
  }

  return {
    valid: true,
    keyId: signingKey.keyId,
    fingerprint: signingKey.fingerprint,
  };
}

export function verifyDetachedPGPSignature(params: PGPVerificationParams): PGPVerificationResult {
  const prep = prepareDetachedVerification(
    params.armoredPublicKey,
    params.signatureBytes,
    params.expectedFingerprint
  );
  if ("error" in prep) return prep.error;

  const hasher = createHasher(prep.detachedSig.hashAlgo);
  params.readChunks((chunk) => hasher.update(chunk));
  hasher.update(prep.trailer);
  return finalizeDetachedVerification(prep.signingKey, prep.detachedSig, hasher.digest());
}

export async function verifyDetachedPGPSignatureAsync(
  params: PGPAsyncVerificationParams
): Promise<PGPVerificationResult> {
  const prep = prepareDetachedVerification(
    params.armoredPublicKey,
    params.signatureBytes,
    params.expectedFingerprint
  );
  if ("error" in prep) return prep.error;

  const digest = await params.computeDigest(prep.detachedSig.hashAlgo, prep.trailer);
  return finalizeDetachedVerification(prep.signingKey, prep.detachedSig, digest);
}
