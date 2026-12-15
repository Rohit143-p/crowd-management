import type { Config } from '@netlify/functions';
import { eq } from 'drizzle-orm';
import { appUsers, db } from '../../db';
import { signSessionToken, verifyPassword } from '../lib/auth';
import { ensureDbOrError, jsonError, parseJsonBody } from '../lib/http';

interface LoginBody {
  email?: string;
  password?: string;
}

export default async (req: Request) => {
  const dbErr = await ensureDbOrError();
  if (dbErr) return dbErr;

  const body = await parseJsonBody<LoginBody>(req);
  const email = body?.email?.trim().toLowerCase() ?? '';
  const password = body?.password ?? '';

  if (!email || !password) {
    return jsonError('Email and password are required.', 400);
  }

  const [user] = await db
    .select()
    .from(appUsers)
    .where(eq(appUsers.email, email))
    .limit(1);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return jsonError('Invalid email / login ID or password.', 401);
  }

  const token = signSessionToken({
    sub: String(user.id),
    email: user.email,
    role: user.role,
    siteId: user.siteId,
  });

  return Response.json({
    token,
    user: {
      id: String(user.id),
      name: user.name,
      email: user.email,
      role: user.role,
      siteId: user.siteId ?? undefined,
      tenantName: user.tenantName,
    },
  });
};

export const config: Config = {
  path: '/api/auth/login',
  method: ['POST'],
};
