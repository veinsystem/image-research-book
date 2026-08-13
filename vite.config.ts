import { defineConfig } from "vite";
import vinext from "vinext";

const LOCAL_D1_ID = "00000000-0000-4000-8000-000000000000";

export default defineConfig(async () => {
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    plugins: [
      vinext(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: {
          main: "./worker/index.ts",
          compatibility_flags: ["nodejs_compat"],
          d1_databases: [{
            binding: "DB",
            database_name: "image-research-book-local",
            database_id: LOCAL_D1_ID,
          }],
          r2_buckets: [{
            binding: "BUCKET",
            bucket_name: "image-research-book-local",
          }],
        },
      }),
    ],
  };
});
