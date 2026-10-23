import path from "path";
import { fileURLToPath } from "url";

import { config } from "dotenv";

import { importFileCatalog } from "./store.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
config({ path: path.join(root, ".env") });
await importFileCatalog(root);
console.log("каталог импортирован");
