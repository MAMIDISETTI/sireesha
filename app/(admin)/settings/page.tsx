import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getCollections } from "@/lib/db";
import { SettingsForm } from "@/components/settings/settings-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);
  if (session!.user.role !== "ADMIN") {
    return <div>Only the owner can edit settings.</div>;
  }
  const { restaurants } = await getCollections();
  const r = await restaurants.findOne({ _id: session!.user.restaurantId });
  if (!r) return <div>Restaurant not found.</div>;

  const restaurant = {
    id: r._id,
    name: r.name,
    phone: r.phone,
    address: r.address,
    whatsappNumber: r.whatsappNumber,
    voiceNumber: r.voiceNumber,
    openingTime: r.openingTime,
    closingTime: r.closingTime,
    taxPercent: r.taxPercent,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">Manage restaurant profile, hours, and integrations.</p>
      </div>
      <SettingsForm restaurant={restaurant} />
      <Card>
        <CardHeader><CardTitle>Webhook URLs</CardTitle></CardHeader>
        <CardContent className="space-y-2 font-mono text-xs">
          <div>WhatsApp:&nbsp; <code className="rounded bg-muted px-1.5 py-0.5">{process.env.APP_URL ?? "https://your-domain"}/api/webhooks/whatsapp</code></div>
          <div>Voice (Twilio):&nbsp; <code className="rounded bg-muted px-1.5 py-0.5">{process.env.APP_URL ?? "https://your-domain"}/api/webhooks/voice</code></div>
          <div>Razorpay:&nbsp; <code className="rounded bg-muted px-1.5 py-0.5">{process.env.APP_URL ?? "https://your-domain"}/api/webhooks/razorpay</code></div>
        </CardContent>
      </Card>
    </div>
  );
}
