"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SettingsPage() {
  const [currency, setCurrency] = useState("");

  useEffect(() => {
    void (async () => {
      const response = await fetch("/api/admin/settings");
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error || "Не получилось");
        return;
      }
      setCurrency(data.currency || "");
    })();
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Настройки</h1>
      <form
        className="flex max-w-sm flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const response = await fetch("/api/admin/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ currency }),
          });
          const data = await response.json();
          if (!response.ok) {
            toast.error(data.error || "Не получилось");
            return;
          }
          setCurrency(data.currency);
          toast.success("Сохранено");
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="currency">Символ валюты</Label>
          <Input id="currency" className="w-28" value={currency} onChange={(event) => setCurrency(event.target.value)} />
        </div>
        <Button type="submit">Сохранить</Button>
      </form>
    </div>
  );
}
