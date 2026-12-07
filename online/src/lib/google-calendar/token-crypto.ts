import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;
const VERSION_PREFIX = "v";

export type EncryptedGoogleToken = string;

function decodeKey(encodedKey: string, version: string): Buffer {
  const key = Buffer.from(encodedKey, "base64");
  if (key.length !== KEY_LENGTH || key.toString("base64") !== encodedKey) {
    throw new Error(`Google token encryption key ${version} must be canonical base64 for exactly 32 bytes`);
  }
  return key;
}

export function getGoogleTokenEncryptionKey(version = "1"): Buffer {
  const envName = `GOOGLE_TOKEN_ENCRYPTION_KEY_V${version}`;
  const encodedKey = process.env[envName];
  if (!encodedKey) {
    throw new Error(`${envName} is not configured`);
  }
  return decodeKey(encodedKey, version);
}

export function encryptGoogleRefreshToken(
  refreshToken: string,
  key: Buffer,
  version = "1",
): EncryptedGoogleToken {
  if (!refreshToken) throw new Error("Google refresh token must not be empty");
  if (key.length !== KEY_LENGTH) throw new Error("Google token encryption key must be 32 bytes");
  if (!/^\\d+$/.test(version)) throw new Error("Unsupported Google token encryption key version");

  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(refreshToken, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    `${VERSION_PREFIX}${version}`,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptGoogleRefreshToken(
  encryptedToken: EncryptedGoogleToken,
  keyResolver: (version: string) => Buffer = (version) => getGoogleTokenEncryptionKey(version),
): string {
  const [versionLabel, ivEncoded, tagEncoded, ciphertextEncoded, ...extra] = encryptedToken.split(".");
  const version = versionLabel?.startsWith(VERSION_PREFIX)
    ? versionLabel.slice(VERSION_PREFIX.length)
    : "";

  if (
    extra.length > 0 ||
    !/^\\d+$/.test(version) ||
    !ivEncoded ||
    !tagEncoded ||
    !ciphertextEncoded
  ) {
    throw new Error("Malformed encrypted Google refresh token");
  }

  const iv = Buffer.from(ivEncoded, "base64url");
  const tag = Buffer.from(tagEncoded, "base64url");
  const ciphertext = Buffer.from(ciphertextEncoded, "base64url");
  if (iv.length !== IV_LENGTH || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Malformed encrypted Google refresh token");
  }

  const decipher = createDecipheriv(ALGORITHM, keyResolver(version), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
