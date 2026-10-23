import path from "path";
import { fileURLToPath } from "url";

import { config } from "dotenv";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { createCategory, createProduct, createSupplier, listCategories, listProducts, listSuppliers, updateProduct } from "./store.js";

config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env") });

const server = new McpServer({ name: "yourstore", version: "1.0.0" });

function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

server.tool("list_categories", "Список категорий магазина", async () => ok(await listCategories()));

server.tool(
  "create_category",
  "Создать категорию",
  { title: z.string(), sort: z.number().optional(), slug: z.string().optional() },
  async (input) => ok(await createCategory(input)),
);

server.tool("list_suppliers", "Список поставщиков", async () => ok(await listSuppliers()));

server.tool(
  "create_supplier",
  "Создать поставщика",
  { title: z.string(), sort: z.number().optional(), slug: z.string().optional() },
  async (input) => ok(await createSupplier(input)),
);

server.tool("list_products", "Список товаров, включая скрытые", async () => ok(await listProducts()));

const productFields = {
  title: z.string(),
  gender: z.enum(["men", "women", "unisex"]),
  category: z.string(),
  supplier: z.string().optional(),
  price: z.number(),
  sizes: z.array(z.string()).optional(),
  in_stock: z.boolean().optional(),
  tryon: z.boolean().optional(),
  image_path: z.string().optional(),
  image_url: z.string().optional(),
  id: z.string().optional(),
};

server.tool("create_product", "Добавить товар и фото в каталог", productFields, async (input) => ok(await createProduct(input)));

server.tool(
  "update_product",
  "Изменить товар. category — slug или id категории. Фото необязательно.",
  {
    id: z.string(),
    title: z.string().optional(),
    gender: z.enum(["men", "women", "unisex"]).optional(),
    category: z.string().optional(),
    supplier: z.string().optional(),
    price: z.number().optional(),
    sizes: z.array(z.string()).optional(),
    in_stock: z.boolean().optional(),
    tryon: z.boolean().optional(),
    image_path: z.string().optional(),
    image_url: z.string().optional(),
  },
  async (input) => ok(await updateProduct(input)),
);

const transport = new StdioServerTransport();
await server.connect(transport);
