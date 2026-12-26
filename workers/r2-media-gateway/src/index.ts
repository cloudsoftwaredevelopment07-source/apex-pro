export interface Env {
  MEDIA_BUCKET: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  R2_PUBLIC_BASE_URL: string;
  ALLOWED_ORIGINS?: string;
}

type DetectedMedia = {
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png' | 'video/mp4' | 'video/webm';
  kind: 'image' | 'video';
  ext: string;
};

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_VIDEO_BYTES = 6 * 1024 * 1024; // 6 MB

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveCorsOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  const configured = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configured.length === 0 || configured.includes('*')) {
    return origin ?? '*';
  }
  if (origin && configured.includes(origin)) {
    return origin;
  }
  return null;
}

function corsHeaders(origin: string | null): HeadersInit {
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(origin),
    },
  });
}

/**
 * Detect real MIME type using file magic bytes (never trusting client Content-Type).
 */
function detectMediaFromMagicBytes(bytes: Uint8Array): DetectedMedia | null {
  if (bytes.length < 12) return null;

  // WebP: "RIFF" (0..3) + size (4..7) + "WEBP" (8..11)
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mimeType: 'image/webp', kind: 'image', ext: 'webp' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', kind: 'image', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mimeType: 'image/png', kind: 'image', ext: 'png' };
  }

  // MP4 / ISO BMFF: "ftyp" at offset 4..7
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return { mimeType: 'video/mp4', kind: 'video', ext: 'mp4' };
  }

  // WebM / EBML: 1A 45 DF A3
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return { mimeType: 'video/webm', kind: 'video', ext: 'webm' };
  }

  return null;
}

function sanitizeFileStem(name: string): string {
  const withoutExt = name.replace(/\.[^.]+$/, '');
  const normalized = withoutExt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return normalized || 'media';
}

async function verifySupabaseJwt(
  request: Request,
  env: Env,
): Promise<{ userId: string } | { error: string; status: number }> {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 'Falta token Authorization Bearer.', status: 401 };
  }

  const supabaseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseAnonKey = env.SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return { error: 'Gateway R2 sin configuración Supabase.', status: 500 };
  }

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authHeader,
    },
  });

  if (!userRes.ok) {
    return { error: 'Token de sesión inválido o expirado.', status: 401 };
  }

  const payload = (await userRes.json()) as { id?: unknown };
  if (typeof payload.id !== 'string' || !UUID_REGEX.test(payload.id)) {
    return { error: 'Respuesta de usuario inválida desde Auth.', status: 401 };
  }

  return { userId: payload.id };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = resolveCorsOrigin(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (origin === null) {
      return jsonResponse({ error: 'Origen no autorizado por CORS.' }, 403, null);
    }

    if (request.method !== 'POST' && request.method !== 'DELETE') {
      return jsonResponse({ error: 'Método no permitido.' }, 405, origin);
    }

    const auth = await verifySupabaseJwt(request, env);
    if ('error' in auth) {
      return jsonResponse({ error: auth.error }, auth.status, origin);
    }

    if (request.method === 'POST') {
      const publicBase = env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
      if (!publicBase) {
        return jsonResponse(
          { error: 'R2_PUBLIC_BASE_URL no configurado en Worker.' },
          500,
          origin,
        );
      }

      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        return jsonResponse({ error: 'Body multipart/form-data inválido.' }, 400, origin);
      }

      const fileEntry = formData.get('file');
      const productIdEntry = formData.get('productId');

      if (!(fileEntry instanceof File)) {
        return jsonResponse({ error: 'Campo "file" requerido.' }, 400, origin);
      }

      const productId = typeof productIdEntry === 'string' ? productIdEntry.trim() : '';
      if (!UUID_REGEX.test(productId)) {
        return jsonResponse({ error: 'Campo "productId" debe ser un UUID válido.' }, 400, origin);
      }

      // Hard pre-read cap before loading into Worker memory
      if (fileEntry.size <= 0 || fileEntry.size > MAX_VIDEO_BYTES) {
        return jsonResponse(
          { error: 'Tamaño de archivo fuera de límite (máx. 6 MB).' },
          413,
          origin,
        );
      }

      const buffer = await fileEntry.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const detected = detectMediaFromMagicBytes(bytes);

      if (!detected) {
        return jsonResponse(
          { error: 'Formato no permitido. Se aceptan WebP, JPEG, PNG, MP4 y WebM reales.' },
          415,
          origin,
        );
      }

      const maxBytes = detected.kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
      if (bytes.byteLength > maxBytes) {
        return jsonResponse(
          {
            error:
              detected.kind === 'image'
                ? 'Las imágenes no pueden superar 2 MB.'
                : 'Los videos no pueden superar 6 MB.',
          },
          413,
          origin,
        );
      }

      const requestedName = formData.get('filename');
      const stem = sanitizeFileStem(
        typeof requestedName === 'string' && requestedName.trim()
          ? requestedName
          : fileEntry.name,
      );
      const uniqueSuffix = crypto.randomUUID().slice(0, 8);
      const storageKey = `${auth.userId}/${productId}/${stem}-${uniqueSuffix}.${detected.ext}`;

      await env.MEDIA_BUCKET.put(storageKey, buffer, {
        httpMetadata: {
          contentType: detected.mimeType,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          ownerId: auth.userId,
          productId,
        },
      });

      const fullUrl = `${publicBase}/${storageKey}`;
      return jsonResponse(
        {
          fullUrl,
          storageKey,
          mimeType: detected.mimeType,
          sizeBytes: bytes.byteLength,
        },
        201,
        origin,
      );
    }

    // DELETE handler: strictly verify ownership prefix
    let storageKey = '';
    try {
      const payload = (await request.json()) as { storageKey?: unknown };
      storageKey = typeof payload.storageKey === 'string' ? payload.storageKey.trim() : '';
    } catch {
      return jsonResponse({ error: 'Body JSON inválido.' }, 400, origin);
    }

    if (
      !storageKey ||
      storageKey.includes('..') ||
      !storageKey.startsWith(`${auth.userId}/`)
    ) {
      return jsonResponse(
        { error: 'No autorizado para eliminar este archivo.' },
        403,
        origin,
      );
    }

    await env.MEDIA_BUCKET.delete(storageKey);
    return jsonResponse({ deleted: true, storageKey }, 200, origin);
  },
};
