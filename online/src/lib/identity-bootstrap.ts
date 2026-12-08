import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  instructors,
  organizationMembers,
  organizations,
  users,
} from "@/lib/db/schema";

export class IdentityBootstrapError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IdentityBootstrapError";
  }
}

export type GoogleIdentity = {
  subject: string;
  email: string;
  name?: string | null;
  image?: string | null;
};

export async function bootstrapGoogleIdentity(identity: GoogleIdentity) {
  const subject = identity.subject.trim();
  const email = identity.email.trim().toLowerCase();
  const fullName = identity.name?.trim() || email;

  if (!subject || !email) throw new IdentityBootstrapError("Verified Google identity is incomplete");
  const organizationName = fullName.slice(0, 160).trim() || email.slice(0, 160);

  const db = getDb();
  return db.transaction(async (tx) => {
    let [user] = await tx
      .select()
      .from(users)
      .where(and(eq(users.authProvider, "google"), eq(users.authSubject, subject)))
      .limit(1);

    if (user && user.email.toLowerCase() !== email) {
      throw new IdentityBootstrapError("Google subject is already linked to a different email");
    }

    if (!user) {
      [user] = await tx.select().from(users).where(eq(users.email, email)).limit(1);

      if (user) {
        if (user.authProvider !== "google" || (user.authSubject && user.authSubject !== subject)) {
          throw new IdentityBootstrapError("Email is already linked to another identity");
        }

        [user] = await tx
          .update(users)
          .set({
            authSubject: subject,
            fullName: user.fullName || fullName,
            avatarUrl: user.avatarUrl || identity.image || null,
            updatedAt: new Date(),
          })
          .where(eq(users.id, user.id))
          .returning();
      } else {
        [user] = await tx
          .insert(users)
          .values({
            authProvider: "google",
            authSubject: subject,
            email,
            fullName,
            avatarUrl: identity.image || null,
          })
          .returning();
      }
    }

    const [activeMembership] = await tx
      .select({ id: organizationMembers.id })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.userId, user.id),
          eq(organizationMembers.status, "active"),
        ),
      )
      .limit(1);

    const [existingMembership] = activeMembership
      ? [activeMembership]
      : await tx
          .select({ id: organizationMembers.id })
          .from(organizationMembers)
          .where(eq(organizationMembers.userId, user.id))
          .limit(1);

    if (!activeMembership && existingMembership) {
      throw new IdentityBootstrapError("Google identity has no active organization membership");
    }

    if (!activeMembership) {
      const [organization] = await tx
        .insert(organizations)
        .values({
          name: organizationName,
          organizationType: "private_instructor",
          timezone: "Europe/Kyiv",
        })
        .returning();

      await tx.insert(organizationMembers).values({
        organizationId: organization.id,
        userId: user.id,
        role: "owner",
        status: "active",
        joinedAt: new Date(),
      });

      await tx.insert(instructors).values({
        organizationId: organization.id,
        userId: user.id,
        displayName: fullName,
        email,
        isActive: true,
      });
    }

    return { userId: user.id, createdOrganization: !activeMembership };
  });
}
