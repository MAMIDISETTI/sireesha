"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { formatINR } from "@/lib/utils";
import { Plus, Minus, ShoppingCart, Sparkles } from "lucide-react";

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  isVeg: boolean;
  categoryId: string | null;
  imageUrl: string | null;
}

interface Props {
  restaurant: { id: string; name: string; taxPercent: number };
  categories: { id: string; name: string }[];
  menuItems: MenuItem[];
  recommendations: { id: string; name: string; price: number }[];
}

export function CustomerOrder({ restaurant, categories, menuItems, recommendations }: Props) {
  const router = useRouter();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [activeCat, setActiveCat] = useState<string>(categories[0]?.id ?? "all");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showCart, setShowCart] = useState(false);

  const visible = useMemo(() => {
    if (activeCat === "all") return menuItems;
    return menuItems.filter((i) => i.categoryId === activeCat);
  }, [menuItems, activeCat]);

  function add(id: string) { setCart((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 })); }
  function remove(id: string) {
    setCart((c) => {
      const nx = { ...c };
      if (!nx[id]) return nx;
      nx[id] -= 1;
      if (nx[id] <= 0) delete nx[id];
      return nx;
    });
  }

  const cartItems = Object.entries(cart)
    .map(([id, qty]) => ({ ...(menuItems.find((m) => m.id === id) || recommendations.find((r) => r.id === id))!, qty }))
    .filter(Boolean) as (MenuItem & { qty: number })[];

  const subtotal = cartItems.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0);
  const tax = Math.round(subtotal * (restaurant.taxPercent / 100));
  const total = subtotal + tax;

  async function placeOrder() {
    if (!phone) {
      alert("Please enter your WhatsApp number to receive updates.");
      return;
    }
    setSubmitting(true);
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantId: restaurant.id,
        customerName: name || undefined,
        customerPhone: phone,
        specialInstructions: note || undefined,
        items: cartItems.map((c) => ({ menuItemId: c.id, quantity: c.qty })),
      }),
    });
    setSubmitting(false);
    if (!res.ok) {
      alert("Couldn't place the order. Please try again.");
      return;
    }
    const { order } = await res.json();
    if (order?.paymentLink) {
      window.location.href = order.paymentLink;
    } else {
      router.push(`/order/${restaurant.id}/track/${order.id}`);
    }
  }

  return (
    <div className="min-h-screen bg-muted/30 pb-32">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="container flex items-center justify-between py-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Order from</div>
            <h1 className="text-xl font-bold">{restaurant.name}</h1>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowCart(true)} className="relative">
            <ShoppingCart className="mr-2 h-4 w-4" /> Cart
            {cartItems.length > 0 && (
              <span className="absolute -right-2 -top-2 grid h-5 min-w-[20px] place-items-center rounded-full bg-primary px-1 text-xs text-primary-foreground">
                {cartItems.reduce((s, i) => s + i.qty, 0)}
              </span>
            )}
          </Button>
        </div>
        <div className="container flex gap-2 overflow-x-auto pb-3">
          <button
            onClick={() => setActiveCat("all")}
            className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm ${activeCat === "all" ? "bg-primary text-primary-foreground" : "bg-background"}`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCat(c.id)}
              className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm ${activeCat === c.id ? "bg-primary text-primary-foreground" : "bg-background"}`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </header>

      <main className="container py-6">
        {recommendations.length > 0 && (
          <Card className="mb-6 border-primary/30 bg-primary/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary" /> Recommended for you
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-3">
                {recommendations.map((r) => (
                  <button key={r.id} onClick={() => add(r.id)} className="rounded-md border bg-background p-3 text-left hover:border-primary">
                    <div className="font-medium">{r.name}</div>
                    <div className="text-sm text-muted-foreground">{formatINR(r.price)} · Tap to add</div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((item) => {
            const qty = cart[item.id] ?? 0;
            return (
              <Card key={item.id}>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={item.isVeg ? "success" : "destructive"}>{item.isVeg ? "VEG" : "NON-VEG"}</Badge>
                      <span className="font-semibold">{item.name}</span>
                    </div>
                    {item.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>}
                    <div className="mt-2 font-bold">{formatINR(item.price)}</div>
                  </div>
                  {qty > 0 ? (
                    <div className="flex items-center gap-2">
                      <Button size="icon" variant="outline" onClick={() => remove(item.id)}><Minus className="h-4 w-4" /></Button>
                      <span className="min-w-[2ch] text-center font-medium">{qty}</span>
                      <Button size="icon" variant="outline" onClick={() => add(item.id)}><Plus className="h-4 w-4" /></Button>
                    </div>
                  ) : (
                    <Button size="sm" onClick={() => add(item.id)}>Add</Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </main>

      {cartItems.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background p-4 shadow-2xl">
          <div className="container flex items-center justify-between gap-4">
            <div className="text-sm">
              <span className="font-semibold">{cartItems.reduce((s, i) => s + i.qty, 0)} items</span>
              {" · "}
              <span className="font-bold">{formatINR(total)}</span>
            </div>
            <Button size="lg" onClick={() => setShowCart(true)}>View Cart →</Button>
          </div>
        </div>
      )}

      {showCart && (
        <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setShowCart(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[90vh] overflow-y-auto rounded-t-2xl bg-background p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold">Your order</h2>
            {cartItems.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Cart is empty.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {cartItems.map((i) => (
                  <div key={i.id} className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">{i.name}</div>
                      <div className="text-xs text-muted-foreground">{formatINR(i.price)} × {i.qty}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="icon" variant="outline" onClick={() => remove(i.id)}><Minus className="h-4 w-4" /></Button>
                      <span className="min-w-[2ch] text-center">{i.qty}</span>
                      <Button size="icon" variant="outline" onClick={() => add(i.id)}><Plus className="h-4 w-4" /></Button>
                    </div>
                  </div>
                ))}

                <div className="mt-3 space-y-1 border-t pt-3 text-sm">
                  <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(subtotal)}</span></div>
                  <div className="flex justify-between"><span>Tax ({restaurant.taxPercent}%)</span><span>{formatINR(tax)}</span></div>
                  <div className="flex justify-between text-base font-bold"><span>Total</span><span>{formatINR(total)}</span></div>
                </div>

                <div className="mt-4 space-y-2">
                  <div className="space-y-1">
                    <Label>Name (optional)</Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>WhatsApp number *</Label>
                    <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91XXXXXXXXXX" required />
                  </div>
                  <div className="space-y-1">
                    <Label>Special instructions</Label>
                    <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
                  </div>
                  <Button size="lg" className="w-full" onClick={placeOrder} disabled={submitting}>
                    {submitting ? "Placing…" : `Pay & Place Order · ${formatINR(total)}`}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
