import crypto from 'node:crypto';

/** Cryptographically strong integer in [0, max). */
export function randInt(max: number): number {
  if (!Number.isSafeInteger(max) || max <= 0) throw new Error('randInt: max must be a positive integer');
  return crypto.randomInt(0, max);
}

export function randFloat(): number {
  return crypto.randomBytes(6).readUIntBE(0, 6) / 2 ** 48;
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hmacSha256(key: crypto.BinaryLike, value: crypto.BinaryLike): Buffer {
  return crypto.createHmac('sha256', key).update(value).digest();
}

export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a.toLowerCase(), 'hex');
  const right = Buffer.from(b.toLowerCase(), 'hex');
  if (left.length !== right.length || left.length === 0) return false;
  return crypto.timingSafeEqual(left, right);
}

/** Weighted pick. Weights must be positive integers. Returns the chosen index. */
export function weightedIndex(weights: number[]): number {
  const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
  if (total <= 0) return 0;
  let roll = randFloat() * total;
  for (let index = 0; index < weights.length; index += 1) {
    roll -= Math.max(0, weights[index]);
    if (roll < 0) return index;
  }
  return weights.length - 1;
}
