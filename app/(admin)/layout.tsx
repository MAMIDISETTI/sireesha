import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { AdminSidebar } from "@/components/layout/admin-sidebar";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (session.user.role === "CHEF") redirect("/kitchen");

  return (
    <div className="flex min-h-screen">
      <AdminSidebar restaurantName={session.user.restaurantName} />
      <main className="flex-1 overflow-x-hidden bg-muted/30">
        <div className="container max-w-7xl py-6">{children}</div>
      </main>
    </div>
  );
}
