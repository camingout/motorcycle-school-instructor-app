import type { NextAuthOptions } from "next-auth";
import { eq } from "drizzle-orm";
import GoogleProvider from "next-auth/providers/google";
import { isAllowedAdminGoogleSignIn } from "./auth-policy";
import { bootstrapGoogleIdentity } from "./identity-bootstrap";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";

const adminEmail = process.env.ADMIN_EMAIL ?? process.env.GOOGLE_ALLOWED_EMAIL;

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
      const allowed = isAllowedAdminGoogleSignIn({
        provider: account?.provider,
        email: profile?.email,
        emailVerified,
        adminEmail,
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
    async jwt({ token }) {
      if (typeof token.userId === "string" && token.userId) return token;

      const email = token.email?.trim().toLowerCase();
      if (!email) return token;

      const [user] = await getDb()
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (user) token.userId = user.id;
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
