// Byte, big-integer and ASCII-armor helpers for the OpenPGP verifier.
// Pure JavaScript for macOS JavaScriptCore (no atob, Buffer or BigInt helpers).

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0").toUpperCase();
  }
  return out;
}

export function bytesToBigInt(bytes: Uint8Array): bigint {
  let hex = "0x";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex === "0x" ? 0n : BigInt(hex);
}

export function bigIntToPaddedBytes(value: bigint, length: number): Uint8Array {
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

export function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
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

export function parseAsciiArmor(text: string): Uint8Array {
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
