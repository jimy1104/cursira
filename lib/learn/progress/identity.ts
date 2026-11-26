import 'server-only';

import { cookies } from 'next/headers';

export const ANON_COOKIE = 'dd_anon_id';

/**
 * Who is learning? A long-lived anonymous id cookie (created on first call). Route handlers only
 * (cookies().set is not allowed during page render).
 */
export async function resolveLearnerId(): Promise<{
  userId: string;
  anonymous: boolean;
  name?: string | null;
}> {
  const jar = await cookies();
  let anon = jar.get(ANON_COOKIE)?.value;
  if (!anon || !/^anon-[\w-]{8,64}$/.test(anon)) {
    anon = `anon-${crypto.randomUUID()}`;
    try {
      jar.set(ANON_COOKIE, anon, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
      });
    } catch {
      // Called from a Server Component: cookie can't be set, id is ephemeral.
    }
  }
  return { userId: anon, anonymous: true };
}
