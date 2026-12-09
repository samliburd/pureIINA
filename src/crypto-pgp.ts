// Pure-JS RFC 4880 OpenPGP RSA (SHA-256 / SHA-512) detached signature verifier
// Designed for macOS JavaScriptCore (no Node.js crypto, TextEncoder, or atob).
// Hashing lives in pgp-hashing.ts and byte/armor helpers in pgp-encoding.ts.

import { Hasher, createHasher, sha1 } from "./pgp-hashing";
import {
  bigIntToPaddedBytes,
  bytesToBigInt,
  bytesToHex,
  modPow,
  parseAsciiArmor,
} from "./pgp-encoding";

export const EVERMEET_FINGERPRINT = "20F6EA3E0CFD6B4C53447A73476C4B611A660874";

export interface PGPAsyncVerificationParams {
  armoredPublicKey: string;
  signatureBytes: Uint8Array;
  expectedFingerprint: string;
  computeDigest: (hashAlgo: number, trailer: Uint8Array) => Promise<Uint8Array>;
}

export interface PGPVerificationResult {
  valid: boolean;
  reason?: string;
  keyId?: string;
  fingerprint?: string;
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
