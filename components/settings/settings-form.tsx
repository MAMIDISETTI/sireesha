"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface R {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  whatsappNumber: string | null;
  voiceNumber: string | null;
  openingTime: string | null;
  closingTime: string | null;
  taxPercent: number;
}

export function SettingsForm({ restaurant }: { restaurant: R }) {
  const [data, setData] = useState<R>(restaurant);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    const res = await fetch(`/api/restaurants/${restaurant.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    setSaving(false);
    if (res.ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  }

  function set<K extends keyof R>(k: K, v: R[K]) {
    setData((d) => ({ ...d, [k]: v }));
  }

  return (
    <Card>
      <CardHeader><CardTitle>Profile & Integrations</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <Label>Restaurant name</Label>
            <Input value={data.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Contact phone</Label>
            <Input value={data.phone ?? ""} onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div className="space-y-1 md:col-span-2">
            <Label>Address</Label>
            <Input value={data.address ?? ""} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>WhatsApp number</Label>
            <Input value={data.whatsappNumber ?? ""} onChange={(e) => set("whatsappNumber", e.target.value)} placeholder="+14155238886" />
          </div>
          <div className="space-y-1">
            <Label>Voice number</Label>
            <Input value={data.voiceNumber ?? ""} onChange={(e) => set("voiceNumber", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Opening time</Label>
            <Input type="time" value={data.openingTime ?? ""} onChange={(e) => set("openingTime", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Closing time</Label>
            <Input type="time" value={data.closingTime ?? ""} onChange={(e) => set("closingTime", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Tax %</Label>
            <Input type="number" step="0.5" value={data.taxPercent} onChange={(e) => set("taxPercent", parseFloat(e.target.value))} />
          </div>
          <div className="md:col-span-2">
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : saved ? "Saved ✓" : "Save changes"}</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
