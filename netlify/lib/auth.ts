import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export interface SessionTokenPayload {
  sub: string;
  email: string;
  role: string;
  siteId?: string | null;
  exp: number;
}

function getAuthSecret(): string {
  const fromNetlify =
    typeof Netlify !== 'undefined' && Netlify?.env ? Netlify.env.get('AUTH_SECRET') : undefined;
  return fromNetlify || process.env['AUTH_SECRET'] || 'kloudspot-netlify-db-dev-secret-change-me';
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}

export function signSessionToken(
  claims: Omit<SessionTokenPayload, 'exp'>,
  ttlSeconds = 60 * 60 * 24,
): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload: SessionTokenPayload = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${header}.${encodedPayload}`;
  const signature = createHmac('sha256', getAuthSecret()).update(signingInput).digest('base64url');
  return `${signingInput}.${signature}`;
}

export function verifySessionToken(req: Request): SessionTokenPayload | null {
  const authHeader = req.headers.get('authorization') ?? req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  const segments = token.split('.');
  if (segments.length !== 3) {
    return null;
  }

  const [header, encodedPayload, signature] = segments;
  const signingInput = `${header}.${encodedPayload}`;
  const expectedSig = createHmac('sha256', getAuthSecret()).update(signingInput).digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
