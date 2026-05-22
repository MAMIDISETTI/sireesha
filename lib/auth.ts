import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { getCollections } from "./db";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        try {
          const { users, restaurants } = await getCollections();
          const user = await users.findOne({ email: credentials.email.toLowerCase() });
          if (!user) return null;

          const ok = await bcrypt.compare(credentials.password, user.passwordHash);
          if (!ok) return null;

          const restaurant = await restaurants.findOne({ _id: user.restaurantId });

          return {
            id: user._id,
            email: user.email,
            name: user.name,
            role: user.role,
            restaurantId: user.restaurantId,
            restaurantName: restaurant?.name,
          } as any;
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          console.error("[auth] MongoDB error:", message);
          // Wrong credentials vs missing seed vs Atlas auth failure
          if (/authentication failed|bad auth|SCRAM/i.test(message)) {
            throw new Error(
              "MongoDB authentication failed. Check DATABASE_URL username/password in .env, then run: npm run db:seed"
            );
          }
          if (/Server selection timeout|ECONNREFUSED/i.test(message)) {
            throw new Error("Cannot reach MongoDB. Check DATABASE_URL and Atlas Network Access (allow your IP).");
          }
          throw new Error(`Database error: ${message}`);
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = (user as any).id;
        token.role = (user as any).role;
        token.restaurantId = (user as any).restaurantId;
        token.restaurantName = (user as any).restaurantName;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
        (session.user as any).restaurantId = token.restaurantId;
        (session.user as any).restaurantName = token.restaurantName;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
