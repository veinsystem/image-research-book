import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getDb() {
  if (!env.DB) {
    throw new Error(
      "Cloudflare D1 binding `DB` is unavailable. Copy wrangler.example.jsonc to an ignored local config, replace its placeholders, and bind your D1 database as `DB`."
    );
  }

  return drizzle(env.DB, { schema });
}
