const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { encryptToken, decryptToken } = require('../utils/tokenEncryption');

describe('tokenEncryption', () => {
  beforeEach(() => {
    process.env.TOKEN_ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  });

  it('encrypts and decrypts a token round-trip with 64-char hex key', () => {
    const raw = 'ya29.a0AfH6SMBx_example_access_token';
    const encrypted = encryptToken(raw);

    assert.ok(encrypted);
    assert.notEqual(encrypted, raw);
    assert.equal(encrypted.split(':').length, 3);
    assert.equal(decryptToken(encrypted), raw);
  });

  it('supports arbitrary passphrase keys via SHA-256 derivation', () => {
    process.env.TOKEN_ENCRYPTION_KEY = 'a-passphrase-for-inboxpilot-tests';
    const raw = '1//0g_refresh_token_sample';
    const encrypted = encryptToken(raw);
    assert.equal(decryptToken(encrypted), raw);
  });

  it('returns null for empty or null inputs', () => {
    assert.equal(encryptToken(null), null);
    assert.equal(encryptToken(''), null);
    assert.equal(decryptToken(null), null);
    assert.equal(decryptToken(''), null);
  });

  it('throws on tampered ciphertext or invalid format', () => {
    const encrypted = encryptToken('sensitive-token');
    const parts = encrypted.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${'ff'.repeat(parts[2].length / 2)}`;

    assert.throws(() => decryptToken(tampered));
    assert.throws(() => decryptToken('not-valid-format'));
  });
});
