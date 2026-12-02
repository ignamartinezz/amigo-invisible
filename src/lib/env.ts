import 'server-only';

/**
 * Variables de entorno del servidor, validadas AL MOMENTO DE USO (lazy) para
 * que `next build` no falle en CI cuando no hay .env.local presente.
 */
export interface ServerEnv {
  NEXT_PUBLIC_SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  ADMIN_SECRET: string;
  ENCRYPTION_KEY: string;
}

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;

  const problems: string[] = [];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  const adminSecret = process.env.ADMIN_SECRET?.trim() ?? '';
  const encryptionKey = process.env.ENCRYPTION_KEY?.trim() ?? '';

  if (!supabaseUrl) {
    problems.push('Falta NEXT_PUBLIC_SUPABASE_URL (la URL pública de tu proyecto Supabase).');
  } else if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(supabaseUrl)) {
    problems.push('NEXT_PUBLIC_SUPABASE_URL no parece una URL válida de Supabase (formato: https://<tu-proyecto>.supabase.co).');
  }

  if (!serviceRoleKey) {
    problems.push('Falta SUPABASE_SERVICE_ROLE_KEY (la service_role key de Supabase; viaja SOLO en el servidor).');
  }

  if (!adminSecret) {
    problems.push('Falta ADMIN_SECRET (la clave secreta del organizador).');
  } else if (adminSecret.length < 8) {
    problems.push('ADMIN_SECRET es demasiado corta: usá al menos 8 caracteres.');
  }

  if (!encryptionKey) {
    problems.push('Falta ENCRYPTION_KEY (la clave AES-256-GCM para cifrar los emparejamientos).');
  } else if (!/^[0-9a-fA-F]{64}$/.test(encryptionKey)) {
    problems.push(
      'ENCRYPTION_KEY tiene que ser exactamente 64 caracteres hexadecimales (32 bytes). ' +
      'Generá una con: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }

  if (problems.length > 0) {
    throw new Error(
      '[amigo-invisible] Variables de entorno incompletas o inválidas:\n' +
      problems.map((p) => `  - ${p}`).join('\n') +
      '\nCopiá .env.example a .env.local y completá los valores reales.',
    );
  }

  cached = {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
    ADMIN_SECRET: adminSecret,
    ENCRYPTION_KEY: encryptionKey,
  };
  return cached;
}
