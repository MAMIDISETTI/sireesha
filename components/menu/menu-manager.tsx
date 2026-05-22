"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { formatINR } from "@/lib/utils";
import { Plus, Trash2, Save } from "lucide-react";

type Category = { id: string; name: string; sortOrder: number };
type Item = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  isAvailable: boolean;
  isVeg: boolean;
  categoryId: string | null;
  imageUrl: string | null;
  category: Category | null;
};

// Re-fetch helper used after add/delete; the API returns docs as `_id`,
// we normalize back to `id` for this client component.
function normalizeItem(i: any): Item {
  return {
    id: i._id ?? i.id,
    name: i.name,
    description: i.description ?? null,
    price: i.price,
    isAvailable: i.isAvailable,
    isVeg: i.isVeg,
    categoryId: i.categoryId ?? null,
    imageUrl: i.imageUrl ?? null,
    category: i.category
      ? { id: i.category._id ?? i.category.id, name: i.category.name, sortOrder: i.category.sortOrder }
      : null,
  };
}
function normalizeCat(c: any): Category {
  return { id: c._id ?? c.id, name: c.name, sortOrder: c.sortOrder };
}

export function MenuManager({
  initialItems,
  initialCategories,
}: {
  initialItems: Item[];
  initialCategories: Category[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [categories, setCategories] = useState(initialCategories);
  const [, startTransition] = useTransition();
  const [draft, setDraft] = useState({
    name: "",
    price: "",
    description: "",
    categoryId: categories[0]?.id ?? "",
    isVeg: true,
  });
  const [newCat, setNewCat] = useState("");

  async function refresh() {
    const r = await fetch("/api/menu").then((r) => r.json());
    setItems(r.items.map(normalizeItem));
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...draft,
        price: parseFloat(draft.price),
      }),
    });
    if (res.ok) {
      setDraft({ ...draft, name: "", price: "", description: "" });
      await refresh();
      startTransition(() => router.refresh());
    }
  }

  async function toggleAvail(id: string, val: boolean) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, isAvailable: val } : i)));
    await fetch(`/api/menu/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: val }),
    });
  }

  async function updatePrice(id: string, price: number) {
    await fetch(`/api/menu/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ price }),
    });
    await refresh();
  }

  async function removeItem(id: string) {
    if (!confirm("Delete this item?")) return;
    await fetch(`/api/menu/${id}`, { method: "DELETE" });
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCat.trim()) return;
    const res = await fetch("/api/menu/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCat.trim(), sortOrder: categories.length + 1 }),
    });
    if (res.ok) {
      const r = await res.json();
      setCategories((c) => [...c, normalizeCat(r.category)]);
      setNewCat("");
    }
  }

  const grouped = categories.map((c) => ({
    cat: c,
    items: items.filter((i) => i.categoryId === c.id),
  }));
  const uncategorized = items.filter((i) => !i.categoryId);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {grouped.map(({ cat, items }) => (
          <Card key={cat.id}>
            <CardHeader>
              <CardTitle className="text-lg">{cat.name}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No items in this category.</p>
              ) : (
                items.map((i) => (
                  <ItemRow key={i.id} item={i} onToggle={toggleAvail} onPrice={updatePrice} onDelete={removeItem} />
                ))
              )}
            </CardContent>
          </Card>
        ))}
        {uncategorized.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-lg">Uncategorized</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {uncategorized.map((i) => (
                <ItemRow key={i.id} item={i} onToggle={toggleAvail} onPrice={updatePrice} onDelete={removeItem} />
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Add new item</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={addItem} className="space-y-3">
              <div className="space-y-1">
                <Label>Name</Label>
                <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label>Price (₹)</Label>
                <Input type="number" step="1" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label>Category</Label>
                <select
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={draft.categoryId}
                  onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
                >
                  <option value="">— None —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Description</Label>
                <Textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.isVeg}
                  onChange={(e) => setDraft({ ...draft, isVeg: e.target.checked })}
                />
                Veg
              </label>
              <Button type="submit" className="w-full">
                <Plus className="mr-2 h-4 w-4" /> Add item
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Categories</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={addCategory} className="flex gap-2">
              <Input placeholder="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <Button type="submit" size="sm">Add</Button>
            </form>
            <ul className="space-y-1 text-sm">
              {categories.map((c) => (
                <li key={c.id} className="flex justify-between rounded-md border px-3 py-2">
                  <span>{c.name}</span>
                  <span className="text-muted-foreground">#{c.sortOrder}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ItemRow({
  item,
  onToggle,
  onPrice,
  onDelete,
}: {
  item: Item;
  onToggle: (id: string, val: boolean) => void;
  onPrice: (id: string, price: number) => void;
  onDelete: (id: string) => void;
}) {
  const [price, setPrice] = useState(String(item.price));
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border bg-background p-3">
      <div className="min-w-[180px] flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium">{item.name}</span>
          <Badge variant={item.isVeg ? "success" : "destructive"}>{item.isVeg ? "VEG" : "NON-VEG"}</Badge>
          {!item.isAvailable && <Badge variant="secondary">OUT OF STOCK</Badge>}
        </div>
        {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
      </div>
      <div className="flex items-center gap-1">
        <span className="text-sm">₹</span>
        <Input
          type="number"
          className="w-24"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          onBlur={() => parseFloat(price) !== item.price && onPrice(item.id, parseFloat(price))}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={item.isAvailable}
          onChange={(e) => onToggle(item.id, e.target.checked)}
        />
        Available
      </label>
      <Button variant="ghost" size="icon" onClick={() => onDelete(item.id)}>
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
    </div>
  );
}
