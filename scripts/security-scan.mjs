import { lstat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const ignored = new Set([".git", "node_modules", "dist", ".next", ".vinext", ".wrangler", "coverage"]);
const allowedEnv = new Set([".env.example"]);
const allowedMedia = new Set([".svg"]);
const findings = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    const relative = path.relative(root, absolute);
    const info = await lstat(absolute);
    if (info.isSymbolicLink()) {
      findings.push({ rule: "symlink", file: relative });
      continue;
    }
    if (entry.isDirectory()) {
      await walk(absolute);
      continue;
    }
    if (/^\.env/.test(entry.name) && !allowedEnv.has(entry.name)) findings.push({ rule: "environment-file", file: relative });
    const extension = path.extname(entry.name).toLowerCase();
    if ([".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp4", ".mov", ".woff", ".woff2", ".ttf", ".otf"].includes(extension) && !allowedMedia.has(extension)) {
      findings.push({ rule: "unreviewed-media", file: relative });
    }
    let source;
    try {
      source = await readFile(absolute, "utf8");
    } catch {
      continue;
    }
    if (relative === "scripts/security-scan.mjs") continue;
    const checks = [
      ["local-user-path", /\/Users\//],
      ["private-email", /[A-Z0-9._%+-]+@icloud\.com/i],
      ["private-domain", /(?:https?:\/\/)?(?:[a-z0-9-]+\.)?veinsystem\.com/i],
      ["openai-project-id", /appgprj_[a-z0-9]+/i],
      ["private-key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
      ["github-token", /gh[pousr]_[A-Za-z0-9]{20,}/],
      ["cloudflare-api-token", /(?:CF_API_TOKEN|CLOUDFLARE_API_TOKEN)\s*=\s*(?!replace-)[^\s#]+/],
      ["non-placeholder-d1-id", /"database_id"\s*:\s*"(?!00000000-0000-4000-8000-000000000000)[0-9a-f-]{36}"/i],
    ];
    for (const [rule, pattern] of checks) {
      if (pattern.test(source)) findings.push({ rule, file: relative });
    }
  }
}

await walk(root);

if (findings.length) {
  const grouped = new Map();
  for (const finding of findings) {
    const files = grouped.get(finding.rule) ?? new Set();
    files.add(finding.file);
    grouped.set(finding.rule, files);
  }
  console.error(`security scan failed: ${findings.length} finding(s)`);
  for (const [rule, files] of grouped) console.error(`- ${rule}: ${[...files].join(", ")}`);
  process.exit(1);
}

console.log("security scan passed: no secret values, private identifiers, local paths, symlinks, or unreviewed media detected");
