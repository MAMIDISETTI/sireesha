import Fuse from "fuse.js";
import type { MenuItem } from "./types";

export interface MatchedItem {
  menuItem: MenuItem;
  score: number;
}

export function matchMenuItem(query: string, menu: MenuItem[]): MatchedItem | null {
  if (!query) return null;
  const fuse = new Fuse(menu, {
    keys: ["name", "description"],
    threshold: 0.4,
    includeScore: true,
  });
  const res = fuse.search(query);
  if (res.length === 0) return null;
  return { menuItem: res[0].item, score: 1 - (res[0].score ?? 0) };
}

export function matchMany(queries: string[], menu: MenuItem[]): Array<MatchedItem | null> {
  return queries.map((q) => matchMenuItem(q, menu));
}
