import type { NextAuthOptions } from "next-auth";
import { and, eq } from "drizzle-orm";
import GoogleProvider from "next-auth/providers/google";
import { isAllowedGoogleSignIn } from "./auth-policy";
import { bootstrapGoogleIdentity } from "./identity-bootstrap";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";


export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  pages: { signIn: "/sign-in" },
  callbacks: {
    async signIn({ profile, account }) {
      const googleProfile = profile as
        | { sub?: string; email_verified?: boolean; name?: string | null; picture?: string | null }
        | undefined;
      const emailVerified = googleProfile?.email_verified === true;
      const allowed = isAllowedGoogleSignIn({
        provider: account?.provider,
        email: profile?.email,
        emailVerified,
      });

      if (!allowed || !googleProfile?.sub || !profile?.email) return false;

      try {
        await bootstrapGoogleIdentity({
          subject: googleProfile.sub,
          email: profile.email,
          name: profile.name,
          image: googleProfile.picture,
        });
        return true;
      } catch (error) {
        console.error("Google identity bootstrap failed", error);
        return false;
      }
    },
    async jwt({ token, profile }) {
      if (typeof token.userId === "string" && token.userId) return token;

      const googleSubject = (profile as { sub?: string } | undefined)?.sub?.trim() || token.sub?.trim();
      const email = token.email?.trim().toLowerCase();
      if (!googleSubject && !email) return token;

      try {
        const db = getDb();
        let user: { id: string } | undefined;

        if (googleSubject) {
          [user] = await db
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.authProvider, "google"), eq(users.authSubject, googleSubject)))
            .limit(1);
        }

        if (!user && email) {
          [user] = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, email))
            .limit(1);
        }

        if (user) token.userId = user.id;
      } catch (error) {
        console.error("Failed to resolve internal user ID for session token", error);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.email) session.user.email = token.email;
      if (session.user && typeof token.userId === "string") {
        session.user.id = token.userId;
      }
      return session;
    },
  },
};
// CI validation: internal user ID session
