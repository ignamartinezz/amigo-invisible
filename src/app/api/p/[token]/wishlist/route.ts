import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { countEvent } from '@/lib/rate-limit';
import { getSupabaseAdmin } from '@/lib/supabase';
import { tokenSchema, wishlistSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  const rate = countEvent(`wishlist:${token}`, 30, 10 * 60 * 1000);
  if (!rate.allowed) {
    return fail(429, 'rate_limited', 'Demasiados guardados seguidos. Esperá un rato.', {
      'Retry-After': String(rate.retryAfterSec),
    });
  }

  const parsed = wishlistSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: rawParticipant, error: lookupError } = await supabase
      .from('participants')
      .select('id')
      .eq('token', token)
      .maybeSingle();
    if (lookupError) {
      logServerError('PATCH /api/p/[token]/wishlist (lookup)', lookupError);
      return fail(500, 'server_error');
    }
    const participant = rawParticipant as { id: string } | null;
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const { error } = await supabase
      .from('participants')
      .update({
        wishlist_items: parsed.data.wishlist_items,
        wishlist_notes: parsed.data.wishlist_notes,
      })
      .eq('id', participant.id);
    if (error) {
      logServerError('PATCH /api/p/[token]/wishlist', error);
      return fail(500, 'server_error');
    }

    return ok({ saved: true });
  } catch (error) {
    logServerError('PATCH /api/p/[token]/wishlist', error);
    return fail(500, 'server_error');
  }
}
