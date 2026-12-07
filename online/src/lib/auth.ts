import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { isAllowedAdminGoogleSignIn } from "./auth-policy";
import { bootstrapGoogleIdentity } from "./identity-bootstrap";

const adminEmail = process.env.ADMIN_EMAIL;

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
    async session({ session, token }) {
      if (session.user && token.email) session.user.email = token.email;
      return session;
    },
  },
};
