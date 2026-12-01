import { timingSafeEqual } from "crypto";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getServerSession as nextGetServerSession } from "next-auth";
import {
  clearAuthFailures,
  clientKey,
  isAuthLocked,
  registerAuthFailure,
} from "@/lib/rate-limit";

function teamEmails(): string[] {
  return (process.env.TEAM_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isTeamEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return teamEmails().includes(email.toLowerCase());
}

function passwordsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    // Equalize length leak a bit: compare against self then fail.
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "Team",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Пароль", type: "password" },
      },
      async authorize(credentials, req) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password ?? "";
        const expected = process.env.TEAM_PASSWORD ?? "";
        // Lock by caller IP (not email) so shared-password brute force
        // cannot lock teammates out of sign-in.
        const key = clientKey({ headers: req?.headers ?? {} });

        if (isAuthLocked(key)) {
          await registerAuthFailure(key);
          return null;
        }

        if (
          !email ||
          !expected ||
          !isTeamEmail(email) ||
          !passwordsMatch(password, expected)
        ) {
          await registerAuthFailure(key);
          return null;
        }

        clearAuthFailures(key);
        return { id: email, email, name: email.split("@")[0] };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.email) {
        token.email = user.email;
        token.isTeam = isTeamEmail(user.email);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.email = (token.email as string) ?? session.user.email;
        (session.user as { isTeam?: boolean }).isTeam = Boolean(token.isTeam);
      }
      return session;
    },
  },
};

export function getSession() {
  return nextGetServerSession(authOptions);
}

export async function requireTeam() {
  const session = await getSession();
  const email = session?.user?.email;
  if (!email || !isTeamEmail(email)) {
    return null;
  }
  return session;
}
