#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { siteOrigins, textExtensions } from "./sites-environments.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const componentRoot = path.join(repoRoot, "mcp", "movidesk");
const componentPrefix = "mcp/movidesk/";
const environmentManifests = {
  production: path.join(componentRoot, ".openai", "hosting.json"),
  homolog: path.join(repoRoot, "mcp", "movidesk-environments", "homolog", ".openai", "hosting.json"),
};

function sameRealPath(left, right) {
  const normalize = (value) => {
    const absolutePath = path.resolve(value);
    if (process.platform !== "win32") return absolutePath;
    return absolutePath
      .replace(/^\\\\\?\\UNC\\/i, "\\\\")
      .replace(/^\\\\\?\\/, "")
      .replaceAll("/", "\\")
      .toLowerCase();
  };
  return normalize(left) === normalize(right);
}
const managedPrefixes = ["app/", "worker/", "config/", "public/", "db/", "drizzle/", "build/"];
const managedRootFiles = new Set([
  ".gitignore",
  "README.md",
  "drizzle.config.ts",
  "eslint.config.mjs",
  "next-env.d.ts",
  "next.config.ts",
  "package.json",
  "package-lock.json",
  "postcss.config.mjs",
  "tsconfig.json",
  "vite.config.ts",
]);

function usage() {
  process.stdout.write(
    [
      "Sincroniza os arquivos-fonte do MCP para um checkout aberto pelo helper oficial do Sites.",
      "",
      "Uso:",
      "  npm run sites:sync -- <caminho-do-checkout-sites> [--target production|homolog] [--dry-run]",
      "",
      "O comando preserva .git, .openai, arquivos ignorados e dados locais do checkout.",
      "Em homologação, URLs de Produção nos arquivos da aplicação são trocadas pela origem configurada.",
      `Origens: production=${siteOrigins.production}; homolog=${siteOrigins.homolog}`,
      "Depois, use o helper oficial do Sites para build, push e empacotamento.",
      "",
    ].join("\n"),
  );
}

function git(cwd, args, options = {}) {
  return execFileSync("git", args, {
    cwd,
    encoding: options.encoding ?? "utf8",
    stdio: options.stdio ?? ["ignore", "pipe", "pipe"],
  });
}

function readJson(filePath, label) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    throw new Error(`${label} ausente ou inválido: ${filePath}`);
  }
}

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function isExcluded(relativePath) {
  return isEnvironmentFilePath(relativePath) || relativePath === ".openai/hosting.json";
}

function isEnvironmentFilePath(relativePath) {
  return relativePath.split("/").some((segment) => /^\.env(?:\.|$)/i.test(segment));
}

function isManagedPath(relativePath) {
  return managedRootFiles.has(relativePath) || managedPrefixes.some((prefix) => relativePath.startsWith(prefix));
}

function contentForTarget(relativePath, content, targetName) {
  if (targetName !== "homolog" || !relativePath.startsWith("app/") || !textExtensions.has(path.extname(relativePath).toLowerCase())) {
    return { content, replacements: 0 };
  }
  const text = content.toString("utf8");
  const productionOrigin = siteOrigins.production;
  const matches = text.match(new RegExp(productionOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) ?? [];
  return {
    content: matches.length ? Buffer.from(text.split(productionOrigin).join(siteOrigins.homolog), "utf8") : content,
    replacements: matches.length,
  };
}

function inspectPath(root, relativePath) {
  const parts = relativePath.split("/");
  const finalPath = path.resolve(root, ...parts);
  if (!isWithin(root, finalPath)) throw new Error(`O caminho sai da raiz permitida: ${relativePath}`);
  let current = root;
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    let info;
    try { info = lstatSync(current); }
    catch (error) {
      if (error.code === "ENOENT") return { path: finalPath, info: undefined };
      throw error;
    }
    if (info.isSymbolicLink()) throw new Error(`O caminho contém link simbólico; sincronização bloqueada: ${relativePath}`);
    if (index < parts.length - 1 && !info.isDirectory()) {
      throw new Error(`O caminho atravessa um componente que não é diretório: ${relativePath}`);
    }
    if (index === parts.length - 1 && !info.isFile()) {
      throw new Error(`O destino não é um arquivo regular: ${relativePath}`);
    }
  }
  return { path: current, info: lstatSync(current) };
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    usage();
    return;
  }

  const dryRun = args.includes("--dry-run");
  const targetIndexes = args.flatMap((arg, index) => arg === "--target" ? [index] : []);
  if (targetIndexes.length > 1 || (targetIndexes.length && !args[targetIndexes[0] + 1])) {
    throw new Error("Informe --target uma única vez, seguido por production ou homolog.");
  }
  const targetName = targetIndexes.length ? args[targetIndexes[0] + 1] : "production";
  if (!Object.hasOwn(environmentManifests, targetName)) throw new Error("O destino precisa ser production ou homolog.");
  const targetArgs = new Set(targetIndexes.length ? [targetIndexes[0], targetIndexes[0] + 1] : []);
  const positional = args.filter((arg, index) => arg !== "--dry-run" && !targetArgs.has(index));
  if (positional.length !== 1) {
    usage();
    process.exitCode = 2;
    return;
  }

  const targetPath = path.resolve(positional[0]);
  if (!existsSync(targetPath) || !statSync(targetPath).isDirectory()) {
    throw new Error("O caminho do checkout Sites não existe ou não é uma pasta.");
  }
  const targetRoot = realpathSync(targetPath);
  if (isWithin(componentRoot, targetRoot) || isWithin(targetRoot, componentRoot)) {
    throw new Error("O checkout Sites não pode ser a pasta do componente nem conter a fonte canônica.");
  }

  const sourceManifest = readJson(environmentManifests[targetName], `Manifesto do destino ${targetName}`);
  const targetManifestPath = path.join(targetRoot, ".openai", "hosting.json");
  const targetManifest = readJson(targetManifestPath, "Manifesto do checkout Sites");
  if (!sourceManifest.project_id || sourceManifest.project_id === readJson(environmentManifests.production, "Manifesto de produção").project_id && targetName === "homolog") {
    throw new Error("O destino homolog precisa ter um project_id próprio, diferente de produção.");
  }
  if (sourceManifest.project_id !== targetManifest.project_id) {
    throw new Error(`O checkout Sites não corresponde ao destino ${targetName}; nenhum arquivo foi alterado.`);
  }

  const targetGitRoot = realpathSync(git(targetRoot, ["rev-parse", "--show-toplevel"]).trim());
  if (!sameRealPath(targetGitRoot, targetRoot)) {
    throw new Error("O caminho informado precisa ser a raiz do checkout Git do Sites.");
  }

  const targetStatus = git(targetRoot, ["status", "--porcelain", "--untracked-files=no"]).trim();
  if (targetStatus) {
    throw new Error("O checkout Sites tem alterações rastreadas locais. Preserve-as e abra um checkout limpo antes de sincronizar.");
  }

  const trackedSourcePaths = git(repoRoot, ["ls-files", "-z", "--", componentPrefix], { encoding: "buffer" })
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .map((repoPath) => repoPath.slice(componentPrefix.length))
    .filter(isManagedPath);

  const sensitivePaths = trackedSourcePaths.filter(isEnvironmentFilePath);
  if (sensitivePaths.length) {
    throw new Error(`A fonte contém arquivos de ambiente rastreados (${sensitivePaths.length}); remova-os do Git antes de sincronizar.`);
  }

  const sourcePaths = trackedSourcePaths.filter((relativePath) => !isExcluded(relativePath));
  const sourceSet = new Set(sourcePaths);
  const preparedSources = new Map();
  let originReplacements = 0;
  for (const relativePath of sourcePaths) {
    const sourceRoot = realpathSync(componentRoot);
    const source = inspectPath(sourceRoot, relativePath);
    if (!isWithin(sourceRoot, source.path) || !source.info?.isFile()) {
      throw new Error(`Arquivo rastreado ausente na fonte canônica: ${relativePath}`);
    }
    const prepared = contentForTarget(relativePath, readFileSync(source.path), targetName);
    preparedSources.set(relativePath, prepared.content);
    originReplacements += prepared.replacements;
  }

  const targetTracked = git(targetRoot, ["ls-files", "-z"], { encoding: "buffer" })
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .map((relativePath) => relativePath.replaceAll("\\", "/"));
  const targetTrackedSet = new Set(targetTracked);
  const stalePaths = targetTracked.filter(
    (relativePath) => isManagedPath(relativePath) && !sourceSet.has(relativePath),
  );
  const actions = [
    ...sourcePaths.map((relativePath) => ({ type: "copy", relativePath })),
    ...stalePaths.map((relativePath) => ({ type: "remove", relativePath })),
  ];

  for (const { type, relativePath } of actions) {
    const target = inspectPath(targetRoot, relativePath);
    if (!isWithin(targetRoot, target.path)) throw new Error(`O caminho sai do checkout Sites: ${relativePath}`);
    if (type === "copy" && target.info && !targetTrackedSet.has(relativePath)) {
      throw new Error(`O destino já contém um arquivo local não rastreado/ignorado; preserve-o antes de sincronizar: ${relativePath}`);
    }
  }

  if (dryRun) {
    process.stdout.write(
      `Simulação para ${targetName} (${siteOrigins[targetName]}): ${sourcePaths.length} arquivos para copiar, ${stalePaths.length} arquivos rastreados obsoletos para remover, ${originReplacements} URLs de Produção ajustadas. Nenhuma alteração feita.\n`,
    );
    return;
  }

  for (const { type, relativePath } of actions) {
    if (relativePath === ".openai" || relativePath.startsWith(".openai/")) continue;
    const targetPath = path.resolve(targetRoot, ...relativePath.split("/"));
    if (!isWithin(targetRoot, targetPath)) throw new Error("Foi detectado um caminho fora do checkout Sites.");

    if (type === "copy") {
      const target = inspectPath(targetRoot, relativePath);
      if (target.info && !targetTrackedSet.has(relativePath)) {
        throw new Error(`O destino já contém um arquivo local não rastreado/ignorado; preserve-o antes de sincronizar: ${relativePath}`);
      }
      mkdirSync(path.dirname(target.path), { recursive: true });
      writeFileSync(target.path, preparedSources.get(relativePath));
    } else if (existsSync(targetPath)) {
      const target = inspectPath(targetRoot, relativePath);
      if (!target.info?.isFile()) throw new Error(`O caminho obsoleto não é um arquivo regular: ${relativePath}`);
      rmSync(target.path);
    }
  }

  process.stdout.write(
    `Sincronização concluída para ${targetName} (${siteOrigins[targetName]}, projeto Sites ${sourceManifest.project_id}): ${sourcePaths.length} arquivos copiados, ${stalePaths.length} obsoletos removidos, ${originReplacements} URLs de Produção ajustadas.\n`,
  );
}

try {
  main();
} catch (error) {
  process.stderr.write(`Falha na sincronização: ${error.message}\n`);
  process.exitCode = 1;
}
