/**
 * Tamper-evident audit trail and anchor (D-24, D-28, AC-D15).
 * Each audit event is hashed together with the previous hash (a hash chain), and batches are
 * reduced to a Merkle root that the anchor service publishes on chain. Only hashes leave the
 * tenant: no personal or financial content is anchored.
 * SHA-256 is implemented synchronously here so verification runs in render and in tests.
 */

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15] ?? 0;
      const w2 = W[i - 2] ?? 0;
      const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
      const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
      W[i] = ((W[i - 16] ?? 0) + s0 + (W[i - 7] ?? 0) + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = [H[0]!, H[1]!, H[2]!, H[3]!, H[4]!, H[5]!, H[6]!, H[7]!];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i]! + W[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0]! + a) >>> 0;
    H[1] = (H[1]! + b) >>> 0;
    H[2] = (H[2]! + c) >>> 0;
    H[3] = (H[3]! + d) >>> 0;
    H[4] = (H[4]! + e) >>> 0;
    H[5] = (H[5]! + f) >>> 0;
    H[6] = (H[6]! + g) >>> 0;
    H[7] = (H[7]! + h) >>> 0;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, "0")).join("");
}

/** Canonical JSON: sorted keys so the same event always hashes the same. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(",")}}`;
}

export type AuditEvent = {
  seq: number;
  at: string;
  tenant: string;
  type: string; // e.g. JournalPosted, PaymentCaptured, AgentKilled
  actor: { kind: "person" | "agent" | "system"; id: string; name: string; delegatedBy?: string };
  subject: string;
  summary: string;
  ruleVersion?: string;
  correlationId: string;
  payloadHash: string; // hash of the business payload (content stays in its owning store)
  prevHash: string;
  hash: string;
};

export const GENESIS = "0".repeat(64);

export function appendAudit(
  chain: AuditEvent[],
  e: Omit<AuditEvent, "seq" | "prevHash" | "hash" | "payloadHash"> & { payload: unknown },
): AuditEvent[] {
  const prev = chain.at(-1);
  const { payload, ...rest } = e;
  const base = {
    ...rest,
    seq: (prev?.seq ?? 0) + 1,
    payloadHash: sha256(canonical(payload)),
    prevHash: prev?.hash ?? GENESIS,
  };
  return [...chain, { ...base, hash: sha256(canonical(base)) }];
}

export type ChainCheck =
  { ok: true; count: number } | { ok: false; brokenAt: number; reason: string };

export function verifyChain(chain: AuditEvent[]): ChainCheck {
  let prev = GENESIS;
  for (const ev of chain) {
    const { hash, ...base } = ev;
    if (ev.prevHash !== prev)
      return {
        ok: false,
        brokenAt: ev.seq,
        reason: `Event ${ev.seq} does not point at the event before it. An event was removed or reordered.`,
      };
    if (sha256(canonical(base)) !== hash)
      return {
        ok: false,
        brokenAt: ev.seq,
        reason: `Event ${ev.seq} was changed after it was recorded.`,
      };
    prev = hash;
  }
  return { ok: true, count: chain.length };
}

export function merkleRoot(hashes: string[]): string {
  if (hashes.length === 0) return GENESIS;
  let level = hashes;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2)
      next.push(sha256(level[i]! + (level[i + 1] ?? level[i]!)));
    level = next;
  }
  return level[0]!;
}

export type MerkleProof = { sibling: string; left: boolean }[];
export function merkleProof(hashes: string[], index: number): MerkleProof {
  const proof: MerkleProof = [];
  let level = hashes;
  let i = index;
  while (level.length > 1) {
    const isRight = i % 2 === 1;
    const sib = isRight ? level[i - 1]! : (level[i + 1] ?? level[i]!);
    proof.push({ sibling: sib, left: isRight });
    const next: string[] = [];
    for (let j = 0; j < level.length; j += 2)
      next.push(sha256(level[j]! + (level[j + 1] ?? level[j]!)));
    level = next;
    i = Math.floor(i / 2);
  }
  return proof;
}
export const verifyProof = (leaf: string, proof: MerkleProof, root: string) =>
  proof.reduce((h, p) => (p.left ? sha256(p.sibling + h) : sha256(h + p.sibling)), leaf) === root;

export type AnchorBatch = {
  id: string;
  from: number;
  to: number;
  root: string;
  anchoredAt: string;
  chain: string;
  tx: string;
  status: "anchored" | "pending";
};

export function anchorBatches(
  chain: AuditEvent[],
  size = 8,
  chainName = "Polygon PoS",
): AnchorBatch[] {
  const out: AnchorBatch[] = [];
  for (let i = 0; i < chain.length; i += size) {
    const slice = chain.slice(i, i + size);
    const root = merkleRoot(slice.map((e) => e.hash));
    const full = slice.length === size;
    out.push({
      id: `B-${String(out.length + 1).padStart(4, "0")}`,
      from: slice[0]!.seq,
      to: slice.at(-1)!.seq,
      root,
      anchoredAt: slice.at(-1)!.at,
      chain: chainName,
      tx: full ? `0x${sha256(root + "tx").slice(0, 64)}` : "",
      status: full ? "anchored" : "pending",
    });
  }
  return out;
}
