import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { KitchenHeader } from "@/components/kitchen/kitchen-header";

export default async function KitchenLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <KitchenHeader restaurantName={session.user.restaurantName ?? "Restaurant"} userName={session.user.name ?? "Chef"} />
      <main className="p-4">{children}</main>
    </div>
  );
}
