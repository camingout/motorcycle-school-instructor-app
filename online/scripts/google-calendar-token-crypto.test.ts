import assert from "node:assert/strict";
import test from "node:test";
import {
  decryptGoogleRefreshToken,
  encryptGoogleRefreshToken,
  decryptGoogleSecret,
  encryptGoogleSecret,
} from "../src/lib/google-calendar/token-crypto.ts";

const key = Buffer.from("0123456789abcdef0123456789abcdef", "utf8");

test("encrypts and decrypts a Google refresh token", () => {
  const encrypted = encryptGoogleRefreshToken("refresh-token-secret", key);
  assert.notEqual(encrypted, "refresh-token-secret");
  assert.equal(decryptGoogleRefreshToken(encrypted, () => key), "refresh-token-secret");
});

test("uses a fresh IV for each encryption", () => {
  const first = encryptGoogleRefreshToken("same-token", key);
  const second = encryptGoogleRefreshToken("same-token", key);
  assert.notEqual(first, second);
});

test("rejects ciphertext modified after encryption", () => {
  const encrypted = encryptGoogleRefreshToken("refresh-token-secret", key);
  const [version, iv, tag, ciphertext] = encrypted.split(".");
  const ciphertextBytes = Buffer.from(ciphertext, "base64url");
  ciphertextBytes[0] ^= 0x01;
  const changed = `${version}.${iv}.${tag}.${ciphertextBytes.toString("base64url")}`;
  assert.throws(() => decryptGoogleRefreshToken(changed, () => key));
});

test("rejects decryption with the wrong key", () => {
  const encrypted = encryptGoogleRefreshToken("refresh-token-secret", key);
  const wrongKey = Buffer.from("abcdef0123456789abcdef0123456789", "utf8");
  assert.throws(() => decryptGoogleRefreshToken(encrypted, () => wrongKey));
});

test("rejects malformed payloads and empty plaintext", () => {
  assert.throws(() => decryptGoogleRefreshToken("not-a-token", () => key));
  assert.throws(() => encryptGoogleRefreshToken("", key));
});
test("binds encrypted OAuth verifiers to their transaction scope with AAD", () => {
  const aad = "google-oauth-pkce:v1:org:instructor:user:state-hash";
  const encrypted = encryptGoogleSecret("pkce-verifier", key, "1", aad);
  assert.equal(decryptGoogleSecret(encrypted, () => key, aad), "pkce-verifier");
  assert.throws(() => decryptGoogleSecret(encrypted, () => key, "different-scope"));
});

test("rejects unsupported encryption key versions", () => {
  assert.throws(() => encryptGoogleSecret("secret", key, "v1"));
});

// CI validation 3
