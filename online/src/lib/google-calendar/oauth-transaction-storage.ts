import "server-only";

import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  googleOAuthTransactions,
  instructors,
  organizationMembers,
  organizations,
} from "@/lib/db/schema";
import {
  GOOGLE_OAUTH_TRANSACTION_TTL_MS,
  createGoogleCodeChallenge,
  hashGoogleOAuthState,
  type GoogleOAuthParameters,
} from "./oauth-pkce";
import {
  decryptGoogleSecret,
  encryptGoogleSecret,
  getGoogleTokenEncryptionKey,
} from "./token-crypto";

const CURRENT_ENCRYPTION_KEY_VERSION = "1";

export type GoogleOAuthTransactionScope = {
  organizationId: string;
  instructorId: string;
  userId: string;
};

function getTransactionAad(
  scope: GoogleOAuthTransactionScope,
  stateHash: string,
): string {
  return [
    "google-oauth-pkce",
    "v1",
    scope.organizationId,
    scope.instructorId,
    scope.userId,
    stateHash,
  ].join(":");
}

/**
 * Persists a short-lived transaction for the authenticated instructor.
 * The caller must derive all scope IDs from the server-side organization context,
 * never from untrusted request parameters.
 */
export async function createGoogleOAuthTransaction(
  scope: GoogleOAuthTransactionScope,
  parameters: GoogleOAuthParameters,
): Promise<string> {
  if (
    !/^[a-f0-9]{64}$/.test(parameters.stateHash) ||
    hashGoogleOAuthState(parameters.state) !== parameters.stateHash
  ) {
    throw new Error("Malformed Google OAuth state hash");
  }
  if (createGoogleCodeChallenge(parameters.codeVerifier) !== parameters.codeChallenge) {
    throw new Error("Google OAuth PKCE challenge does not match its verifier");
  }

  const now = Date.now();
  const expiresAt = parameters.expiresAt.getTime();
  if (
    !Number.isFinite(expiresAt) ||
    expiresAt <= now ||
    expiresAt > now + GOOGLE_OAUTH_TRANSACTION_TTL_MS
  ) {
    throw new Error("Google OAuth transaction expiry is outside the allowed window");
  }

  const db = getDb();
  const [authorizedInstructor] = await db
    .select({ id: instructors.id })
    .from(organizationMembers)
    .innerJoin(
      instructors,
      and(
        eq(instructors.organizationId, organizationMembers.organizationId),
        eq(instructors.userId, organizationMembers.userId),
      ),
    )
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(and(
      eq(organizationMembers.organizationId, scope.organizationId),
      isNull(organizations.deletedAt),
      eq(organizationMembers.userId, scope.userId),
      eq(organizationMembers.status, "active"),
      eq(instructors.id, scope.instructorId),
      eq(instructors.isActive, true),
    ))
    .limit(1);

  if (!authorizedInstructor) {
    throw new Error("Google Calendar connection is not authorized for this instructor");
  }

  const aad = getTransactionAad(scope, parameters.stateHash);
  const encryptedVerifier = encryptGoogleSecret(
    parameters.codeVerifier,
    getGoogleTokenEncryptionKey(CURRENT_ENCRYPTION_KEY_VERSION),
    CURRENT_ENCRYPTION_KEY_VERSION,
    aad,
  );

  const [created] = await db
    .insert(googleOAuthTransactions)
    .values({
      organizationId: scope.organizationId,
      instructorId: scope.instructorId,
      userId: scope.userId,
      stateHash: parameters.stateHash,
      codeVerifierCiphertext: encryptedVerifier,
      encryptionKeyVersion: CURRENT_ENCRYPTION_KEY_VERSION,
      expiresAt: parameters.expiresAt,
    })
    .returning({ id: googleOAuthTransactions.id });

  if (!created) throw new Error("Google OAuth transaction could not be persisted");
  return created.id;
}

/**
 * Atomically deletes and returns a matching, unexpired transaction.
 * A concurrent/replayed callback can win at most once. The active membership
 * and instructor ownership are rechecked in the same DELETE statement.
 */
export async function consumeGoogleOAuthTransaction(
  scope: GoogleOAuthTransactionScope,
  stateHash: string,
): Promise<{ codeVerifier: string; transactionId: string } | null> {
  if (!/^[a-f0-9]{64}$/.test(stateHash)) return null;

  const [consumed] = await getDb()
    .delete(googleOAuthTransactions)
    .where(and(
      eq(googleOAuthTransactions.organizationId, scope.organizationId),
      eq(googleOAuthTransactions.instructorId, scope.instructorId),
      eq(googleOAuthTransactions.userId, scope.userId),
      eq(googleOAuthTransactions.stateHash, stateHash),
      gt(googleOAuthTransactions.expiresAt, sql`now()`),
      sql`exists (
        select 1
        from ${organizationMembers}
        inner join ${instructors}
          on ${instructors.organizationId} = ${organizationMembers.organizationId}
          and ${instructors.userId} = ${organizationMembers.userId}
        inner join ${organizations}
          on ${organizations.id} = ${organizationMembers.organizationId}
        where ${organizations.deletedAt} is null
          and ${organizationMembers.organizationId} = ${googleOAuthTransactions.organizationId}
          and ${organizationMembers.userId} = ${googleOAuthTransactions.userId}
          and ${organizationMembers.status} = 'active'
          and ${instructors.id} = ${googleOAuthTransactions.instructorId}
          and ${instructors.isActive} = true
      )`,
    ))
    .returning({
      id: googleOAuthTransactions.id,
      stateHash: googleOAuthTransactions.stateHash,
      codeVerifierCiphertext: googleOAuthTransactions.codeVerifierCiphertext,
      encryptionKeyVersion: googleOAuthTransactions.encryptionKeyVersion,
    });

  if (!consumed) return null;

  const ciphertextKeyVersion = consumed.codeVerifierCiphertext.split(".")[0]?.slice(1);
  if (ciphertextKeyVersion !== consumed.encryptionKeyVersion) {
    throw new Error("Google OAuth transaction encryption key version mismatch");
  }

  const aad = getTransactionAad(scope, consumed.stateHash);
  const codeVerifier = decryptGoogleSecret(
    consumed.codeVerifierCiphertext,
    (version) => getGoogleTokenEncryptionKey(version),
    aad,
  );

  return { codeVerifier, transactionId: consumed.id };
}

/** Removes expired rows; safe to run periodically from a protected server job. */
export async function deleteExpiredGoogleOAuthTransactions(): Promise<number> {
  const deleted = await getDb()
    .delete(googleOAuthTransactions)
    .where(sql`${googleOAuthTransactions.expiresAt} <= now()`)
    .returning({ id: googleOAuthTransactions.id });

  return deleted.length;
}
