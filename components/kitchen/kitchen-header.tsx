"use client";

import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { LogOut, ChefHat } from "lucide-react";

export function KitchenHeader({ restaurantName, userName }: { restaurantName: string; userName: string }) {
  return (
    <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-3">
      <div className="flex items-center gap-3">
        <ChefHat className="h-6 w-6 text-orange-400" />
        <div>
          <div className="text-sm uppercase tracking-wider text-slate-400">Kitchen Live</div>
          <div className="font-semibold">{restaurantName}</div>
        </div>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <span className="text-slate-400">Logged in as <span className="font-medium text-slate-200">{userName}</span></span>
        <Button variant="secondary" size="sm" onClick={() => signOut({ callbackUrl: "/login" })}>
          <LogOut className="mr-1.5 h-4 w-4" /> Sign out
        </Button>
      </div>
    </header>
  );
}
