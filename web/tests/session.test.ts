import { describe, expect, it } from 'vitest';
import {
  decryptCookiePayload,
  encryptCookiePayload,
  parseCookies,
} from '../server/session.js';

describe('server/session AES-256-GCM cookie encryption', () => {
  const secret = 'test-session-secret-with-more-than-32-characters';

  it('encrypts and decrypts payloads accurately', () => {
    const payload = {
      accessToken: 'ya29.abc',
      refreshToken: '1//xyz',
      expiryMs: 1_900_000_000_000,
      user: { name: 'Tester', email: 'test@example.com' },
    };

    const encrypted = encryptCookiePayload(payload, secret);
    expect(encrypted.split('.')).toHaveLength(3);
    expect(encrypted).not.toContain('ya29.abc');

    const decrypted = decryptCookiePayload<typeof payload>(encrypted, secret);
    expect(decrypted).toEqual(payload);
  });

  it('rejects tampered ciphertext or wrong secret', () => {
    const encrypted = encryptCookiePayload({ accessToken: 'secret-token' }, secret);
    const parts = encrypted.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}AA`;

    expect(decryptCookiePayload(tampered, secret)).toBeNull();
    expect(decryptCookiePayload(encrypted, 'different-secret-value-1234567890')).toBeNull();
    expect(decryptCookiePayload('not.valid', secret)).toBeNull();
  });

  it('parses Cookie headers safely', () => {
    const parsed = parseCookies('foo=bar%20baz; fa_session=abc.def.ghi; empty=');
    expect(parsed).toEqual({
      foo: 'bar baz',
      fa_session: 'abc.def.ghi',
      empty: '',
    });
  });
});
