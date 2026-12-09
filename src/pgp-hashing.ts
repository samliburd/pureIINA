// Hash functions for the OpenPGP verifier: SHA-1 (key fingerprints) and streaming SHA-256 / SHA-512.
// Pure JavaScript for macOS JavaScriptCore, which has no Node.js crypto.

export interface Hasher {
  update(data: Uint8Array): void;
  digest(): Uint8Array;
}


// --- SHA-1 (used only for RFC 4880 v4 key fingerprint calculation) ---
export function sha1(data: Uint8Array): Uint8Array {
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

export function createHasher(hashAlgo: number): Hasher {
  if (hashAlgo === 8) return new Sha256Hasher();
  if (hashAlgo === 10) return new Sha512Hasher();
  throw new Error(`Unsupported OpenPGP hash algorithm ID: ${hashAlgo}`);
}
