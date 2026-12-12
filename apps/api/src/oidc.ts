import { base64UrlDecode, decodeBase64UrlJson } from './jwt';

export type OidcProvider = 'google' | 'apple';
export interface OidcJwk extends JsonWebKey { kid?: string; }
export type JwksFetcher = (url: string) => Promise<{ keys: OidcJwk[] }>;

export interface VerifyOidcOptions {
  provider: OidcProvider;
  idToken: string;
  expectedAudience: string;
  jwksFetcher?: JwksFetcher;
  nowSec?: number;
}

export interface VerifiedOidcUser {
  provider: OidcProvider;
  sub: string;
  email?: string;
}

const PROVIDER_CONFIG: Record<OidcProvider, { jwksUrl: string; issuers: readonly string[] }> = {
  google: {
    jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
  },
  apple: {
    jwksUrl: 'https://appleid.apple.com/auth/keys',
    issuers: ['https://appleid.apple.com'],
  },
};

const defaultJwksFetcher: JwksFetcher = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`JWKS fetch failed (${res.status})`);
  return (await res.json()) as { keys: OidcJwk[] };
};

export async function verifyOidcIdToken(opts: VerifyOidcOptions): Promise<VerifiedOidcUser> {
  const parts = opts.idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) throw new Error('Malformed OIDC token');
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported OIDC header');

  const payload = decodeBase64UrlJson<{
    iss?: string; aud?: string | string[]; sub?: string; exp?: number; email?: string;
  }>(parts[1]);
  const cfg = PROVIDER_CONFIG[opts.provider];
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const audOk = Array.isArray(payload.aud)
    ? payload.aud.includes(opts.expectedAudience)
    : payload.aud === opts.expectedAudience;
  if (!payload.iss || !cfg.issuers.includes(payload.iss)) throw new Error('Invalid OIDC issuer');
  if (!audOk) throw new Error('Invalid OIDC audience');
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Expired or invalid OIDC claims');
  }

  const jwks = await (opts.jwksFetcher ?? defaultJwksFetcher)(cfg.jwksUrl);
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Matching OIDC JWK not found');

  const key = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
  );
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, base64UrlDecode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!valid) throw new Error('Invalid OIDC signature');
  return { provider: opts.provider, sub: payload.sub, email: payload.email };
}
