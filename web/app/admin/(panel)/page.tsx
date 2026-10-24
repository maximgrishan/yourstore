"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Category = { id: string; slug: string; title: string };
type Supplier = { id: string; title: string };
type SizeOption = { label: string; caption: string; chest: string; waist: string; hips: string };
type Product = {
  id: string;
  title: string;
  gender: string;
  category: string;
  supplierId: string;
  supplier: string;
  price: number;
  sizes: SizeOption[];
  inStock: boolean;
  tryon: boolean;
};

const blankSize = (label: string): SizeOption => ({ label, caption: "", chest: "", waist: "", hips: "" });
const emptySizes: SizeOption[] = ["S", "M", "L", "XL"].map(blankSize);

const empty = {
  id: "",
  title: "",
  gender: "men",
  categoryId: "",
  supplierId: "",
  price: "",
  sizes: emptySizes,
  inStock: true,
  tryon: true,
};

export default function ProductsPage() {
  const [rows, setRows] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [file, setFile] = useState<File | null>(null);
  const [stamp, setStamp] = useState(() => Date.now());

  async function load() {
    const response = await fetch("/api/admin/products");
    const data = await response.json();
    if (!response.ok) {
      toast.error(data.error || "Не получилось");
      return;
    }
    setRows(data.products);
    setCategories(data.categories);
    setSuppliers(data.suppliers);
    setStamp(Date.now());
  }

  useEffect(() => {
    void load();
  }, []);

  function edit(row: Product) {
    const category = categories.find((entry) => entry.slug === row.category);
    setForm({
      id: row.id,
      title: row.title,
      gender: row.gender,
      categoryId: category?.id || "",
      supplierId: row.supplierId || "",
      price: String(row.price),
      sizes: row.sizes?.length ? row.sizes : emptySizes,
      inStock: row.inStock,
      tryon: row.tryon,
    });
    setFile(null);
    setOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Товары</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => { setForm({ ...empty, sizes: emptySizes.map((size) => ({ ...size })), categoryId: categories[0]?.id || "" }); setFile(null); }}>Добавить</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{form.id ? "Товар" : "Новый товар"}</DialogTitle>
            </DialogHeader>
            <form
              className="space-y-3"
              onSubmit={async (event) => {
                event.preventDefault();
                const body = new FormData();
                body.set("title", form.title);
                body.set("gender", form.gender);
                body.set("categoryId", form.categoryId);
                body.set("supplierId", form.supplierId);
                body.set("price", form.price);
                body.set("sizes", JSON.stringify(form.sizes));
                body.set("inStock", String(form.inStock));
                body.set("tryon", String(form.tryon));
                if (file) body.set("image", file);
                const response = await fetch(form.id ? `/api/admin/products/${form.id}` : "/api/admin/products", {
                  method: form.id ? "PATCH" : "POST",
                  body,
                });
                const data = await response.json();
                if (!response.ok) {
                  toast.error(data.error || "Не получилось");
                  return;
                }
                toast.success("Сохранено");
                setOpen(false);
                await load();
              }}
            >
              <div className="space-y-2">
                <Label>Название</Label>
                <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Пол</Label>
                <Select value={form.gender} onValueChange={(gender) => setForm({ ...form, gender })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="men">Мужское</SelectItem>
                    <SelectItem value="women">Женское</SelectItem>
                    <SelectItem value="unisex">Унисекс</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Категория</Label>
                <Select value={form.categoryId} onValueChange={(categoryId) => setForm({ ...form, categoryId })}>
                  <SelectTrigger><SelectValue placeholder="Категория" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>{entry.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Поставщик</Label>
                <Select value={form.supplierId || "none"} onValueChange={(supplierId) => setForm({ ...form, supplierId: supplierId === "none" ? "" : supplierId })}>
                  <SelectTrigger><SelectValue placeholder="Поставщик" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Не выбран</SelectItem>
                    {suppliers.map((entry) => (
                      <SelectItem key={entry.id} value={entry.id}>{entry.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Цена</Label>
                <Input value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Размеры</Label>
                {form.sizes.map((size, index) => (
                  <div key={index} className="grid grid-cols-2 gap-2 rounded-md border border-border p-3">
                    {([
                      ["label", "Размер"],
                      ["caption", "RU"],
                      ["chest", "Грудь, см"],
                      ["waist", "Талия, см"],
                      ["hips", "Бёдра, см"],
                    ] as const).map(([key, placeholder]) => (
                      <Input
                        key={key}
                        value={size[key]}
                        placeholder={placeholder}
                        onChange={(event) => {
                          const sizes = form.sizes.map((entry, place) => place === index ? { ...entry, [key]: event.target.value } : entry);
                          setForm({ ...form, sizes });
                        }}
                      />
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setForm({ ...form, sizes: form.sizes.filter((_, place) => place !== index) })}
                    >
                      Убрать
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" onClick={() => setForm({ ...form, sizes: [...form.sizes, blankSize("")] })}>
                  Размер
                </Button>
              </div>
              <div className="space-y-2">
                <Label>Фото</Label>
                <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] || null)} />
              </div>
              {form.id ? (
                <div className="flex size-40 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                  <img className="max-h-full max-w-full object-contain" src={`/api/media/${form.id}?v=${stamp}`} alt="" />
                </div>
              ) : null}
              <div className="flex items-center gap-2">
                <Checkbox id="inStock" checked={form.inStock} onCheckedChange={(value) => setForm({ ...form, inStock: value === true })} />
                <Label htmlFor="inStock">В наличии</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="tryon" checked={form.tryon} onCheckedChange={(value) => setForm({ ...form, tryon: value === true })} />
                <Label htmlFor="tryon">Примерка</Label>
              </div>
              <Button type="submit">Сохранить</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      <div className="rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16" />
              <TableHead>Название</TableHead>
              <TableHead>Поставщик</TableHead>
              <TableHead>Цена</TableHead>
              <TableHead>Наличие</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                    <img className="max-h-full max-w-full object-contain" src={`/api/media/${row.id}?v=${stamp}`} alt="" />
                  </div>
                </TableCell>
                <TableCell>{row.title}</TableCell>
                <TableCell>{row.supplier || "—"}</TableCell>
                <TableCell>{row.price}</TableCell>
                <TableCell>{row.inStock ? "да" : "скрыт"}</TableCell>
                <TableCell className="text-right">
                  <Button variant="outline" size="sm" onClick={() => edit(row)}>Изменить</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
