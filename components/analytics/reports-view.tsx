"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatINR } from "@/lib/utils";
import { Download } from "lucide-react";

interface Props {
  initialFrom: string;
  initialTo: string;
  summary: { totalRevenue: number; totalOrders: number; aov: number };
  channels: { channel: string; count: number; revenue: number }[];
  topItems: { name: string; qty: number }[];
}

export function ReportsView({ initialFrom, initialTo, summary, channels, topItems }: Props) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  function exportCSV() {
    const url = `/api/analytics/reports?format=csv&from=${from}&to=${to}`;
    window.open(url, "_blank");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Reports</h1>
          <p className="text-sm text-muted-foreground">Sales, channels, and top items.</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label>From</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>To</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button onClick={() => location.assign(`/reports?from=${from}&to=${to}`)}>Apply</Button>
          <Button variant="outline" onClick={exportCSV}>
            <Download className="mr-2 h-4 w-4" /> CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Total Revenue (paid)</div>
            <div className="text-2xl font-bold">{formatINR(summary.totalRevenue)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Total Orders</div>
            <div className="text-2xl font-bold">{summary.totalOrders}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">Avg Order Value</div>
            <div className="text-2xl font-bold">{formatINR(summary.aov)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Channel breakdown</CardTitle></CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr><th className="py-2">Channel</th><th>Orders</th><th>Revenue</th></tr>
            </thead>
            <tbody>
              {channels.length === 0 ? (
                <tr><td colSpan={3} className="py-4 text-muted-foreground">No data in range.</td></tr>
              ) : channels.map((c) => (
                <tr key={c.channel} className="border-t">
                  <td className="py-2 font-medium">{c.channel}</td>
                  <td>{c.count}</td>
                  <td>{formatINR(c.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Top selling items</CardTitle></CardHeader>
        <CardContent>
          {topItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">No data in range.</p>
          ) : (
            <ol className="space-y-2 text-sm">
              {topItems.map((t, i) => (
                <li key={t.name} className="flex items-center justify-between rounded-md border p-2">
                  <span><span className="text-muted-foreground">#{i + 1}</span> &nbsp;{t.name}</span>
                  <span className="font-semibold">{t.qty} sold</span>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
