import path from "path";
import { config as loadEnv } from "dotenv";

loadEnv({ path: path.resolve(process.cwd(), "../.env") });

/** @type {import("next").NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp"],
  devIndicators: false,
};

export default nextConfig;
