const encoder = new TextEncoder()
const PASSWORD_HASH_ITERATIONS = 100_000

const encodeBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')

export const decodeBase64Url = (value: string) => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/g, '')
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4)
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0))
}

export async function passwordHash(
  password: string,
  salt = crypto.getRandomValues(new Uint8Array(16)),
) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const saltBuffer = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: saltBuffer,
    iterations: PASSWORD_HASH_ITERATIONS,
    hash: 'SHA-256',
  }, key, 256)
  return { salt: encodeBase64Url(salt), hash: encodeBase64Url(new Uint8Array(bits)) }
}

export async function sign(payload: Record<string, unknown>, secret: string) {
  const header = encodeBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = encodeBase64Url(encoder.encode(JSON.stringify(payload)))
  const data = header + '.' + body
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data)))
  return data + '.' + encodeBase64Url(signature)
}

export async function verify(token: string, secret: string) {
  try {
    const parts = token.split('.')
    if (parts.length !== 3 || parts.some(part => !part)) return null
    const [headerPart, payloadPart, signaturePart] = parts
    const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(headerPart))) as { alg?: string; typ?: string }
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    const valid = await crypto.subtle.verify('HMAC', key, decodeBase64Url(signaturePart), encoder.encode(headerPart + '.' + payloadPart))
    if (!valid) return null
    const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(payloadPart))) as {
      sub?: unknown
      exp?: unknown
      email?: unknown
      ver?: unknown
    }
    if (typeof payload.sub !== 'string' || !payload.sub || typeof payload.email !== 'string' || !Number.isFinite(payload.exp)) return null
    return Number(payload.exp) > Math.floor(Date.now() / 1000)
      ? { sub: payload.sub, exp: Number(payload.exp), email: payload.email, ver: Number(payload.ver ?? 0) }
      : null
  } catch {
    return null
  }
}

export function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index]
  return difference === 0
}
