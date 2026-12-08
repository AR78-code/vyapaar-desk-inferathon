import { existsSync } from "node:fs";
export function loadLocalEnv() {
  for (const p of [".env", "../.env"])
    if (existsSync(p)) process.loadEnvFile(p);
}
