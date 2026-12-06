// R2 image storage for the menu editor (ADR-0010).
// Uploads are validated by magic bytes and dimensions on the server; the
// client-supplied filename and Content-Type are never trusted.

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 2000;

const FORMATS = {
  jpeg: { contentType: 'image/jpeg', ext: 'jpg' },
  png: { contentType: 'image/png', ext: 'png' },
  webp: { contentType: 'image/webp', ext: 'webp' }
};

export function sniffImage(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

function u16be(bytes, offset) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function u32be(bytes, offset) {
  return (
    (bytes[offset] * 0x1000000) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function u24le(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

// Minimal dimension readers. Returns { width, height } or null.
export function imageDimensions(bytes, format) {
  try {
    if (format === 'png') {
      if (bytes.length < 24) return null;
      return { width: u32be(bytes, 16), height: u32be(bytes, 20) };
    }
    if (format === 'jpeg') {
      let offset = 2; // skip SOI
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) return null;
        const marker = bytes[offset + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const length = u16be(bytes, offset + 2);
        if (length < 2) return null;
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof) {
          return {
            height: u16be(bytes, offset + 5),
            width: u16be(bytes, offset + 7)
          };
        }
        offset += 2 + length;
      }
      return null;
    }
    if (format === 'webp') {
      const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (chunk === 'VP8X') {
        return {
          width: 1 + u24le(bytes, 24),
          height: 1 + u24le(bytes, 27)
        };
      }
      if (chunk === 'VP8 ') {
        if (bytes.length < 30) return null;
        if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
        return {
          width: u16be(bytes, 26) & 0x3fff,
          height: u16be(bytes, 28) & 0x3fff
        };
      }
      if (chunk === 'VP8L') {
        if (bytes.length < 25) return null;
        const bits = u32be(bytes, 21);
        return {
          width: 1 + (bits & 0x3fff),
          height: 1 + ((bits >> 14) & 0x3fff)
        };
      }
      return null;
    }
  } catch {
    return null;
  }
  return null;
}

export function validateImageBytes(bytes) {
  if (!bytes || bytes.length === 0) {
    return { error: 'File gambar masih kosong.' };
  }
  if (bytes.length > MAX_IMAGE_BYTES) {
    return { error: 'Gambar terlalu besar. Maksimal 2 MB.' };
  }
  const format = sniffImage(bytes);
  if (!format) {
    return { error: 'Gambar harus JPG, PNG, atau WebP.' };
  }
  const dims = imageDimensions(bytes, format);
  if (dims && (dims.width > MAX_IMAGE_DIMENSION || dims.height > MAX_IMAGE_DIMENSION)) {
    return { error: 'Gambar terlalu besar. Maksimal 2000 piksel.' };
  }
  return { format, contentType: FORMATS[format].contentType, ext: FORMATS[format].ext };
}

export async function putMedia(env, key, bytes, contentType) {
  if (!env.MEDIA) throw new Error('R2 bucket MEDIA belum diatur.');
  await env.MEDIA.put(key, bytes, {
    httpMetadata: { contentType, cacheControl: 'public, max-age=31536000, immutable' }
  });
}

export async function getMedia(env, key) {
  if (!env.MEDIA) return null;
  return env.MEDIA.get(key);
}

export async function deleteMedia(env, key) {
  if (!env.MEDIA) return;
  await env.MEDIA.delete(key);
}

// Serve GET /media/<key>. Returns null when the object does not exist so
// the caller can fall back to a static placeholder asset.
export async function serveMedia(request, env, key) {
  const object = await getMedia(env, key);
  if (!object) return null;
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(object.body, { headers });
}
