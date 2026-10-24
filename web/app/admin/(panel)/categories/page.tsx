"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Category = { id: string; slug: string; title: string; sort: number; fitHint?: string };

export default function CategoriesPage() {
  const [rows, setRows] = useState<Category[]>([]);
  const [title, setTitle] = useState("");
  const [sort, setSort] = useState("10");

  async function load() {
    const response = await fetch("/api/admin/categories");
    const data = await response.json();
    if (!response.ok) {
      toast.error(data.error || "Не получилось");
      return;
    }
    setRows(data.categories);
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Категории</h1>
      <form
        className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const response = await fetch("/api/admin/categories", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title, sort: Number(sort) }),
          });
          const data = await response.json();
          if (!response.ok) {
            toast.error(data.error || "Не получилось");
            return;
          }
          setTitle("");
          toast.success("Категория добавлена");
          await load();
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="title">Название</Label>
          <Input id="title" value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sort">Порядок</Label>
          <Input id="sort" className="w-24" value={sort} onChange={(event) => setSort(event.target.value)} />
        </div>
        <Button type="submit">Добавить</Button>
      </form>
      <div className="rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Название</TableHead>
              <TableHead>Подсказка для примерки</TableHead>
              <TableHead>Порядок</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Input
                    defaultValue={row.title}
                    onBlur={async (event) => {
                      if (event.target.value === row.title) return;
                      const response = await fetch(`/api/admin/categories/${row.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ title: event.target.value, sort: row.sort, fitHint: row.fitHint || "" }),
                      });
                      const data = await response.json();
                      if (!response.ok) toast.error(data.error || "Не получилось");
                      else await load();
                    }}
                  />
                </TableCell>
                <TableCell>
                  <Input
                    key={`${row.id}-${row.fitHint || ""}`}
                    defaultValue={row.fitHint || ""}
                    onBlur={async (event) => {
                      if (event.target.value === (row.fitHint || "")) return;
                      const response = await fetch(`/api/admin/categories/${row.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ title: row.title, sort: row.sort, fitHint: event.target.value }),
                      });
                      const data = await response.json();
                      if (!response.ok) toast.error(data.error || "Не получилось");
                      else await load();
                    }}
                  />
                </TableCell>
                <TableCell className="w-28">
                  <Input
                    defaultValue={String(row.sort)}
                    onBlur={async (event) => {
                      const next = Number(event.target.value);
                      if (next === row.sort) return;
                      const response = await fetch(`/api/admin/categories/${row.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ title: row.title, sort: next, fitHint: row.fitHint || "" }),
                      });
                      const data = await response.json();
                      if (!response.ok) toast.error(data.error || "Не получилось");
                      else await load();
                    }}
                  />
                </TableCell>
                <TableCell className="w-28 text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const response = await fetch(`/api/admin/categories/${row.id}`, { method: "DELETE" });
                      const data = await response.json();
                      if (!response.ok) toast.error(data.error || "Не получилось");
                      else {
                        toast.success("Удалено");
                        await load();
                      }
                    }}
                  >
                    Удалить
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
