import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      name?: string | null;
      email?: string | null;
      image?: string | null;
      isTeam?: boolean;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    isTeam?: boolean;
  }
}
