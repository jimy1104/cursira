import { getIllustration } from '@/lib/learn/tutor/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 90;

/**
 * GET /api/tutor/illustration?slug=… → field-manual image (generated once per
 * skill when DEEPDIVE_IMAGES=on, then served from the disk cache). 404 when
 * off/unavailable: the UI shows its built-in SVG instead.
 */
export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug') ?? '';
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) return new Response('Bad slug', { status: 400 });
  const img = await getIllustration(slug).catch(() => null);
  if (!img) return new Response('No illustration', { status: 404 });
  return new Response(Buffer.from(img.base64, 'base64'), {
    headers: { 'Content-Type': img.mediaType, 'Cache-Control': 'public, max-age=604800, immutable' },
  });
}
