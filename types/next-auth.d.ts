import "next-auth";
import type { Role } from "@/lib/types";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      role: Role;
      restaurantId: string;
      restaurantName?: string;
    };
  }

  interface User {
    id: string;
    role: Role;
    restaurantId: string;
    restaurantName?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: Role;
    restaurantId: string;
    restaurantName?: string;
  }
}
