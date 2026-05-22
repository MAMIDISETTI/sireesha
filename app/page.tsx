import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Phone, MessageSquare, Globe, Sparkles, ChefHat, BarChart3 } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-background to-background">
      <nav className="container flex items-center justify-between py-6">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground font-bold">
            AI
          </div>
          <span className="text-lg font-semibold">Restaurant OS</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/order/demo-restaurant">
            <Button variant="ghost">Order Demo</Button>
          </Link>
          <Link href="/login">
            <Button>Staff Login</Button>
          </Link>
        </div>
      </nav>

      <section className="container py-16 text-center md:py-24">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border bg-background px-4 py-1.5 text-sm">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          Production-ready AI ordering for restaurants
        </div>
        <h1 className="mt-6 text-4xl font-bold tracking-tight md:text-6xl">
          Take orders on <span className="text-primary">voice</span>,{" "}
          <span className="text-primary">WhatsApp</span> & web — automatically.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          GPT-4o powered ordering assistant. Real-time kitchen dashboard. Razorpay payment links.
          Built for multi-tenant restaurants in India.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/login"><Button size="lg">Launch Dashboard</Button></Link>
          <Link href="/order/demo-restaurant"><Button size="lg" variant="outline">Try Demo Menu</Button></Link>
        </div>
      </section>

      <section className="container grid gap-6 pb-20 md:grid-cols-3">
        {[
          { icon: Phone, title: "AI Voice Ordering", text: "Inbound calls answered by GPT-4o using Whisper STT and ElevenLabs TTS." },
          { icon: MessageSquare, title: "WhatsApp Bot", text: "Conversational ordering with menu fuzzy-match, cart, and payment links." },
          { icon: Globe, title: "Web Ordering", text: "Mobile-first customer storefront per restaurant. No app required." },
          { icon: ChefHat, title: "Kitchen Live View", text: "Real-time order feed via Socket.io with audio alerts for chefs." },
          { icon: BarChart3, title: "Owner Analytics", text: "Revenue, channel mix, peak hours, top items. CSV export." },
          { icon: Sparkles, title: "Smart Suggestions", text: "Time-of-day & history-based recommendations to boost AOV." },
        ].map((f, i) => (
          <Card key={i}>
            <CardContent className="pt-6">
              <f.icon className="h-8 w-8 text-primary" />
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
            </CardContent>
          </Card>
        ))}
      </section>
    </div>
  );
}
