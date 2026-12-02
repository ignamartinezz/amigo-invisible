import { isAdminAuthenticated } from '@/lib/admin-auth';
import { ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok({ authenticated: await isAdminAuthenticated() });
}
