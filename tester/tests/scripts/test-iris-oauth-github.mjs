import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const repo = "gmtth/beta-all";

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  if (result.error || result.status !== 0) {
    throw new Error(command + " falhou. Verifique a instalação, autenticação e permissões.");
  }
  return result.stdout.trim();
}

export function parseArgs(args) {
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    if (key === "--ci" && !options["--ci"]) { options["--ci"] = true; i--; continue; }
    const value = args[i + 1];
    if (!value || !["--pr", "--target"].includes(key) || options[key]) {
      throw new Error("Uso: node tester/tests/scripts/test-iris-oauth-github.mjs [--pr N] [--target production|homolog]");
    }
    if (key === "--pr" && !/^[1-9][0-9]*$/.test(value)) throw new Error("Número de PR inválido.");
    if (key === "--target" && !["production", "homolog"].includes(value)) throw new Error("Ambiente inválido.");
    options[key] = value;
  }
  return options;
}

export const requiredQualityChecks = [
  "GitHub Actions workflow lint",
  "Node tests, build, and typecheck",
  "Cross-platform script regression tests",
  "MCP v2 spike tests",
  "Plugin regression and catalog validation",
  "Supabase migrations and pgTAP on isolated database",
  "Work-process MCP and Supabase integration",
  "Work-process admin browser regression tests",
  "Iris OAuth boundary and GitHub CLI",
];

export function summarizeChecks(pages, sha) {
  if (!Array.isArray(pages) || !pages.length ||
      pages.some(page => !page || !Array.isArray(page.check_runs))) {
    throw new Error("Resposta inválida da API de checks.");
  }
  const checks = pages.flatMap(page => page.check_runs);
  if (!checks.length || checks.some(check => !check || check.head_sha !== sha || typeof check.name !== "string")) {
    throw new Error("Checks ausentes ou de outra revisão.");
  }
  const names = new Set(checks.map(check => check.name));
  return {
    passed: checks.filter(check => check.status === "completed" && check.conclusion === "success"),
    pending: checks.filter(check => check.status !== "completed"),
    other: checks.filter(check => check.status === "completed" && check.conclusion !== "success"),
    missing: requiredQualityChecks.filter(name => !names.has(name)),
  };
}
function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options["--ci"] && (process.env.GITHUB_ACTIONS !== "true" || options["--target"])) throw new Error("Modo CI reservado ao GitHub Actions, sem smoke externo.");
  run("gh", ["auth", "status", "--hostname", "github.com"]);
  const sha = run("git", ["rev-parse", "HEAD"]);
  if (options["--ci"] && process.env.EXPECTED_SHA && process.env.EXPECTED_SHA !== sha) throw new Error("SHA de CI divergente.");
  const localTree = run("git", ["rev-parse", "HEAD^{tree}"]);
  if (run("git", ["status", "--porcelain"])) throw new Error("Árvore de trabalho com alterações não commitadas.");
  const remoteTree = run("gh", ["api", "repos/" + repo + "/git/commits/" + sha, "--jq", ".tree.sha"]);
  if (localTree !== remoteTree) throw new Error("Árvore local diferente do GitHub.");
  if (!options["--ci"] || options["--pr"]) {
    const pr = JSON.parse(run("gh", ["pr", "view", ...(options["--pr"] ? [options["--pr"]] : []), "--repo", repo, "--json", "number,headRefOid"]));
    if (pr.headRefOid !== sha) throw new Error("A PR aponta para outra revisão. Atualize a branch antes de validar.");
    console.log("PR #" + pr.number + " verificada: " + sha);
  }
  console.log("Árvore Git verificada: " + sha);
  run(process.execPath, ["--test", "tester/tests/scripts/iris-oauth-contract.test.mjs", "tester/tests/scripts/iris-oauth-github.test.mjs"]);
  if (options["--ci"]) {
    console.log("Contrato sintético aprovado. Os checks desta execução ainda estão em andamento.");
    return;
  }
  const mcp = resolve(root, "mcp/movidesk");
  run(process.execPath, ["node_modules/tsx/dist/cli.mjs", "--test", "../../tester/tests/mcp/oauth-reconnect-boundary.test.ts"], mcp);
  console.log("Testes sintéticos OAuth aprovados.");
  const pages = JSON.parse(run("gh", ["api", "--paginate", "--slurp", "repos/" + repo + "/commits/" + sha + "/check-runs?filter=latest&per_page=100"]));
  const checks = summarizeChecks(pages, sha);
  console.log("Checks: " + checks.passed.length + " aprovados, " + checks.pending.length + " pendentes, " + checks.other.length + " com outra conclusão.");
  if (checks.missing.length) console.error("Checks obrigatórios ausentes: " + checks.missing.join(", "));
  if (checks.pending.length || checks.other.length || checks.missing.length) process.exitCode = 1;
  if (options["--target"]) {
    const result = spawnSync(process.execPath, ["scripts/smoke-iris-oauth-discovery.mjs", options["--target"]], { cwd: root, stdio: "inherit" });
    if (result.error || result.status !== 0) process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
