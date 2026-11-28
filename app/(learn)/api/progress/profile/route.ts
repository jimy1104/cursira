import { z } from 'zod';
import { resolveLearnerId } from '@/lib/learn/progress/identity';
import type { ProfilePatch } from '@/lib/learn/progress/economy';
import { editProfile } from '@/lib/learn/progress/service';
import { badRequest, respond } from '../_respond';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const hex = z.string().regex(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);

const lookSchema = z
  .object({
    face: z.string().max(20),
    mouth: z.string().max(20),
    skin: hex,
    blush: z.boolean(),
    eyes: z.string().max(20),
    eyeColor: hex,
    hair: z.string().max(20),
    hairColor: hex,
    outfit: z.string().max(30),
    outfitColor: hex,
    items: z.array(z.string().max(30)).max(10),
    // avatar-v2: body, separate pieces, pet (unknown ids are coerced by
    // sanitizeLook; premium ones are ownership-checked in updateProfile)
    build: z.string().max(20),
    height: z.string().max(20),
    bottom: z.string().max(30),
    bottomColor: hex,
    shoes: z.string().max(30),
    shoesColor: hex,
    outer: z.string().max(30),
    outerColor: hex,
    pet: z.string().max(30),
    petNames: z
      .record(z.string().max(30), z.string().max(40))
      .refine((r) => Object.keys(r).length <= 40, 'Too many pet names'),
  })
  .partial();

const bodySchema = z.object({
  displayName: z.string().max(80).optional(),
  look: lookSchema.optional(),
  room: z
    .object({
      mode: z.enum(['solid', 'gradient', 'theme']),
      color: hex,
      color2: hex,
      theme: z.enum(['reef', 'bedroom', 'space', 'library']),
    })
    .partial()
    .optional(),
  recentColors: z.array(hex).max(24).optional(),
});

/** Edit display name, character look, room background and recent colors. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues);
  const { userId } = await resolveLearnerId();
  // Unknown ids (face, hair…) are coerced by sanitizeLook, premium items are
  // checked for ownership in updateProfile.
  return respond(() => editProfile(userId, parsed.data as ProfilePatch));
}
