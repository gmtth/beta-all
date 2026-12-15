#!/usr/bin/env node

import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { StringDecoder } from "node:string_decoder";
import { accessSync, constants, existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prependWindowsPath } from "./windows-env.mjs";
import { siteOrigins } from "./sites-environments.mjs";

const monorepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteManifests = {
  production: path.join(monorepoRoot, "mcp", "movidesk", ".openai", "hosting.json"),
  homolog: path.join(monorepoRoot, "mcp", "movidesk-environments", "homolog", ".openai", "hosting.json"),
};

function requireWorkerOwnedMcp(manifest) {
  if (manifest.capabilities !== undefined &&
      (!Array.isArray(manifest.capabilities) || manifest.capabilities.includes("mcp"))) {
    throw new Error("Pré-voo bloqueado: o Worker da Íris é o único servidor OAuth de /mcp. Remova a capability nativa mcp do manifesto Sites.");
  }
}

function usage() {
  process.stdout.write(
    [
      "Executa o workflow oficial do Sites em um workspace temporário isolado.",
      "Valida projeto, dependências e destino do pacote antes do build/commit/push.",
      "No Windows, usa npm.cmd sem o quoting incompatível do helper e prioriza o tar nativo.",
      "",
      "Uso:",
      "  npm run sites:workflow:homolog -- --helper <caminho-absoluto-site-workflow.mjs> --project-id <id>",
      "  npm run sites:workflow -- --target production --helper <caminho-absoluto-site-workflow.mjs> --project-id <id>",
      "",
      "Envie um único objeto JSON pelo stdin. Credenciais nunca devem ir em argumentos, arquivos ou logs.",
      "Workspaces com checkout são preservados; workspaces vazios são removidos.",
      "",
    ].join("\n"),
  );
}

function parseArgs(args) {
  const values = new Map();
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (!["--helper", "--project-id", "--target"].includes(flag) || values.has(flag) || !args[index + 1]) {
      throw new Error("Use --target, --helper e --project-id, cada um uma vez.");
    }
    values.set(flag, args[++index]);
  }

  const helper = values.get("--helper");
  const projectId = values.get("--project-id");
  const target = values.get("--target");
  if (!helper || !path.isAbsolute(helper) || !projectId || !/^[A-Za-z0-9_-]+$/.test(projectId) || !Object.hasOwn(siteManifests, target)) {
    throw new Error("Informe --target production|homolog, o caminho absoluto do helper oficial e o project_id exato do Site.");
  }

  let expectedManifest;
  try { expectedManifest = JSON.parse(readFileSync(siteManifests[target], "utf8")); }
  catch { throw new Error(`O manifesto do destino ${target} está ausente ou inválido.`); }
  if (!expectedManifest?.project_id || projectId !== expectedManifest.project_id) {
    throw new Error(`O project_id não corresponde ao manifesto do destino ${target}.`);
  }
  requireWorkerOwnedMcp(expectedManifest);

  const helperPath = validateOfficialHelper(helper);
  return { helperPath, projectId, target };
}

function validateOfficialHelper(helper) {
  const helperPath = realpathSync(helper);
  const roots = [process.env.CODEX_HOME, path.join(os.homedir(), ".codex")]
    .filter(Boolean)
    .map((codexHome) => path.join(codexHome, "plugins", "cache", "openai-curated-remote", "sites"));
  const pluginRoots = roots.map((root) => { try { return realpathSync(root); } catch { return undefined; } }).filter(Boolean);
  const pluginRoot = pluginRoots.find((root) => isWithin(root, helperPath));
  if (!pluginRoot) throw new Error("Não encontrei o helper no cache instalado do plugin oficial Sites do Codex.");

  const relative = path.relative(pluginRoot, helperPath);
  const parts = relative.split(path.sep);
  if (!isWithin(pluginRoot, helperPath) || parts.length !== 3 || parts[1] !== "scripts" || parts[2] !== "site-workflow.mjs") {
    throw new Error("O helper precisa vir de plugins/cache/openai-curated-remote/sites/<versão>/scripts no CODEX_HOME.");
  }

  const scriptsDirectory = path.dirname(helperPath);
  for (const name of ["site-workflow.mjs", "build-site.mjs", "package-site.mjs"]) {
    const candidate = path.join(scriptsDirectory, name);
    const metadata = lstatSync(candidate);
    const resolved = realpathSync(candidate);
    if (!metadata.isFile() || metadata.isSymbolicLink() || !isWithin(scriptsDirectory, resolved)) {
      throw new Error(`O helper Sites instalado está incompleto ou contém um caminho inválido: ${name}.`);
    }
  }
  return helperPath;
}

function readInput() {
  return new Promise((resolve, reject) => {
    let value = "";
    const interactive = Boolean(process.stdin.isTTY && typeof process.stdin.setRawMode === "function");
    const finish = (error) => {
      process.stdin.removeListener("data", onData);
      process.stdin.removeListener("end", onEnd);
      if (interactive) process.stdin.setRawMode(false);
      process.stdin.pause();
      error ? reject(error) : resolve(value);
    };
    const onData = (chunk) => {
      value += chunk;
      if (value.includes("\u0003")) {
        finish(new Error("Workflow cancelado."));
      } else if (value.length > 65536) {
        finish(new Error("O JSON do workflow excede o limite permitido."));
      } else if (value.includes("\n") || value.includes("\r")) {
        try { JSON.parse(value.trim()); finish(); } catch { /* O JSON pode estar formatado em várias linhas. */ }
      }
    };
    const onEnd = () => finish();

    if (interactive) {
      process.stderr.write("Envie o JSON do workflow do Sites (entrada oculta):\n");
      process.stdin.setRawMode(true);
    }
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", onData);
    process.stdin.once("end", onEnd);
    process.stdin.resume();
  });
}

function statFile(filePath) {
  try { return statSync(filePath).isFile(); } catch { return false; }
}

function pathEntryExists(filePath) {
  try { lstatSync(filePath); return true; }
  catch (error) { if (error.code === "ENOENT") return false; throw error; }
}

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function parseWorkflowInput(inputText, projectId, helperPath) {
  let request;
  try { request = JSON.parse(inputText); } catch { throw new Error("Envie um objeto JSON válido para o workflow do Sites."); }
  if (!request || typeof request !== "object" || Array.isArray(request)) throw new Error("O workflow do Sites precisa ser um objeto JSON.");
  let preflightCheckout;

  if (request.source !== undefined) {
    const checkoutPath = request.source?.checkout_path;
    if (request.source?.project_id !== projectId || typeof checkoutPath !== "string" || !path.isAbsolute(checkoutPath) || !existsSync(checkoutPath) || !statSync(checkoutPath).isDirectory()) {
      throw new Error("A abertura precisa corresponder ao project_id e apontar para um checkout existente.");
    }
    const checkout = realpathSync(checkoutPath);
    if (isWithin(monorepoRoot, checkout)) throw new Error("O checkout do Site precisa ficar fora do monorepo beta-all.");
    let gitRoot;
    try { gitRoot = realpathSync(execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: checkout, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()); }
    catch { throw new Error("O checkout do Site não tem um repositório Git válido."); }
    if (gitRoot !== checkout) throw new Error("O caminho informado não é a raiz do checkout Git do Site.");
    const manifestPath = path.join(checkout, ".openai", "hosting.json");
    let manifest;
    try { manifest = JSON.parse(readFileSync(manifestPath, "utf8")); } catch { throw new Error("O checkout não contém um .openai/hosting.json válido."); }
    if (manifest?.project_id !== projectId) throw new Error("O project_id do checkout não corresponde ao Site selecionado.");
    requireWorkerOwnedMcp(manifest);

    if (request.archivePath !== undefined) {
      if (request.commands !== undefined && !validCommands(request.commands)) {
        throw new Error("commands precisa conter comandos no formato de listas de argumentos.");
      }
      if (process.platform === "win32") {
        const systemRoot = process.env.SystemRoot || process.env.WINDIR || "C:\\Windows";
        const nativeTar = path.join(systemRoot, "System32", "tar.exe");
        if (!statFile(nativeTar)) throw new Error(`Windows package publishing requires the native tar.exe at ${nativeTar}.`);
      }
      if (typeof request.archivePath !== "string" || !path.isAbsolute(request.archivePath)) throw new Error("archivePath precisa ser um caminho absoluto.");
      const archivePath = path.resolve(request.archivePath);
      const archiveParent = path.dirname(archivePath);
      if (!existsSync(archiveParent) || !statSync(archiveParent).isDirectory()) throw new Error("A pasta de destino do pacote não existe; crie-a antes de iniciar a publicação.");
      try { accessSync(archiveParent, constants.W_OK); } catch { throw new Error("A pasta de destino do pacote não permite gravação."); }
      if (pathEntryExists(archivePath)) throw new Error("O caminho de pacote já está ocupado, inclusive por symlink; escolha um destino novo para evitar sobrescrita.");
      const actualArchivePath = path.join(realpathSync(archiveParent), path.basename(archivePath));
      if (isWithin(checkout, archivePath) || isWithin(checkout, actualArchivePath)) throw new Error("O pacote precisa ficar fora do checkout do Site para não entrar no commit.");
      const packageHelper = path.join(path.dirname(helperPath), "package-site.mjs");
      if (!statFile(packageHelper)) throw new Error("O helper package-site.mjs não foi encontrado junto ao workflow oficial.");
      request.archivePath = archivePath;
      request.commands ??= [];
      if (!Array.isArray(request.commands)) throw new Error("commands precisa ser uma lista de comandos.");
      ensureBuildCommand(request.commands, path.join(path.dirname(helperPath), "build-site.mjs"));
      preflightCheckout = checkout;
    }
  } else if (request.archivePath !== undefined) {
    throw new Error("Abra o Site primeiro e informe o resultado em source antes de publicar.");
  }

  if (request.commands !== undefined && !validCommands(request.commands)) {
    throw new Error("commands precisa conter comandos no formato de listas de argumentos.");
  }
  return { inputText: JSON.stringify(request), checkoutPath: preflightCheckout };
}

function ensureBuildCommand(commands, buildHelperPath) {
  if (!statFile(buildHelperPath)) throw new Error("O helper build-site.mjs não foi encontrado junto ao workflow oficial.");
  const buildReferences = commands.flatMap((args, index) => args.flatMap((arg, argumentIndex) =>
    typeof arg === "string" && path.basename(arg).toLowerCase() === "build-site.mjs" ? [{ index, argumentIndex, arg }] : [],
  ));
  if (buildReferences.length > 1) throw new Error("Informe o helper oficial de build no máximo uma vez.");
  const buildReference = buildReferences[0];
  let suppliedBuildHelper;
  if (buildReference) {
    if (!path.isAbsolute(buildReference.arg)) throw new Error("O build helper precisa ser informado por caminho absoluto.");
    try { suppliedBuildHelper = realpathSync(buildReference.arg); } catch { throw new Error("O build helper informado não existe."); }
  }
  if (buildReference && suppliedBuildHelper !== buildHelperPath) {
    throw new Error("O comando de build precisa apontar para o build-site.mjs da mesma instalação oficial do Sites.");
  }
  if (buildReference && (buildReference.argumentIndex !== 1 || commands[buildReference.index].length !== 2 ||
      ![process.execPath, "node"].includes(commands[buildReference.index][0]))) {
    throw new Error("Execute o build helper oficial diretamente como [node, build-site.mjs].");
  }
  const buildIndex = buildReference?.index ?? -1;
  // The installed Sites helper quotes each package-manager token for cmd.exe;
  // that form resolves npm-prefix.js relative to the project and fails on Windows.
  // cmd.exe /c with one fixed npm.cmd command string is also how npm ci runs above.
  if (process.platform === "win32") {
    const command = [process.env.ComSpec || "cmd.exe", "/d", "/s", "/c", "npm.cmd run build"];
    if (buildIndex >= 0) commands[buildIndex] = command;
    else commands.push(command);
  } else if (buildIndex < 0) commands.push([process.execPath, buildHelperPath]);
}

function validCommands(commands) {
  return Array.isArray(commands) && commands.every((command) =>
    Array.isArray(command) && command.length > 0 && typeof command[0] === "string" && command[0].trim().length > 0 &&
    command.every((arg) => typeof arg === "string" && !arg.includes("\0")),
  );
}

function removeNpmLifecycleEnvironment(environment) {
  for (const key of Object.keys(environment)) {
    const normalized = key.toLowerCase();
    if (normalized.startsWith("npm_lifecycle_") || normalized.startsWith("npm_package_") ||
        ["npm_execpath", "npm_node_execpath", "npm_command", "npm_config_local_prefix", "npm_config_user_agent", "init_cwd"].includes(normalized)) {
      delete environment[key];
    }
  }
  return environment;
}

async function prepareSiteDependencies(checkout) {
  const packagePath = path.join(checkout, "package.json");
  const lockPath = path.join(checkout, "package-lock.json");
  let manifest;
  try { manifest = JSON.parse(readFileSync(packagePath, "utf8")); } catch { throw new Error("Pré-voo bloqueado: package.json ausente ou inválido."); }
  if (!existsSync(lockPath)) throw new Error("Pré-voo bloqueado: package-lock.json ausente; não é seguro instalar dependências sem lockfile.");
  if (manifest.packageManager && !/^npm(?:@|$)/.test(manifest.packageManager)) throw new Error("Pré-voo bloqueado: o projeto declara outro gerenciador de pacotes; ajuste o workflow para ele.");

  const dependenciesPath = path.join(checkout, "node_modules");
  const markerPath = path.join(dependenciesPath, ".beta-sites-dependencies.json");
  const fingerprint = createHash("sha256")
    .update(readFileSync(packagePath)).update("\0").update(readFileSync(lockPath)).update("\0").update(process.versions.node.split(".")[0])
    .digest("hex");
  const linkedDependencies = lstatSafe(dependenciesPath)?.isSymbolicLink() ?? false;
  const marker = linkedDependencies ? undefined : readJsonSafe(markerPath);
  const buildBinary = path.join(dependenciesPath, ".bin", process.platform === "win32" ? "vinext.cmd" : "vinext");
  if (marker?.fingerprint === fingerprint && statFile(buildBinary)) {
    process.stderr.write("Pré-voo: dependências instaladas e compatíveis com os manifests.\n");
    return;
  }
  if (linkedDependencies) {
    if (statFile(buildBinary)) {
      process.stderr.write("Pré-voo: usando dependências vinculadas existentes; instalação ignorada para preservar a pasta compartilhada.\n");
      return;
    }
    throw new Error("Pré-voo bloqueado: node_modules é um link e não contém Vinext; não vou executar npm ci sobre dependências compartilhadas.");
  }

  process.stderr.write("Pré-voo: instalando dependências com npm ci no checkout isolado...\n");
  const result = await runNpmCi(checkout);
  if (result !== 0) throw new Error("Pré-voo bloqueado: npm ci falhou; nenhum commit ou push foi iniciado.");
  if (!statFile(buildBinary)) throw new Error("Pré-voo bloqueado: npm ci terminou, mas o executável Vinext não foi encontrado.");
  writeFileSync(markerPath, `${JSON.stringify({ fingerprint }, null, 2)}\n`, { flag: "w" });
  process.stderr.write("Pré-voo: dependências prontas.\n");
}

function runNpmCi(cwd) {
  const command = process.platform === "win32" ? (process.env.ComSpec || "cmd.exe") : "npm";
  const args = process.platform === "win32" ? ["/d", "/s", "/c", "npm ci"] : ["ci"];
  const child = spawn(command, args, { cwd, env: removeNpmLifecycleEnvironment({ ...process.env }), stdio: "inherit", windowsHide: true });
  return new Promise((resolve, reject) => {
    child.once("error", () => reject(new Error("Não foi possível iniciar npm ci no checkout do Site.")));
    child.once("close", (code) => resolve(code ?? 1));
  });
}

function lstatSafe(filePath) { try { return lstatSync(filePath); } catch { return undefined; } }
function readJsonSafe(filePath) { try { return JSON.parse(readFileSync(filePath, "utf8")); } catch { return undefined; } }

function printHelperOutput(line, ending = "\n") { process.stdout.write(line + ending); }

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) return usage();

  let selected;
  try { selected = parseArgs(args); } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  const workspace = mkdtempSync(path.join(os.tmpdir(), "beta-sites-workflow-"));
  process.stderr.write(`Destino Sites: ${selected.target} (${siteOrigins[selected.target]}, projeto ${selected.projectId})\n`);
  process.stderr.write(`Workspace isolado do Sites: ${workspace}\n`);

  let input;
  try {
    input = await readInput();
    const validatedInput = parseWorkflowInput(input, selected.projectId, selected.helperPath);
    input = validatedInput.inputText;
    if (validatedInput.checkoutPath) await prepareSiteDependencies(validatedInput.checkoutPath);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    rmSync(workspace, { recursive: true, force: true });
    process.exitCode = 1;
    return;
  }

  const environment = removeNpmLifecycleEnvironment({ ...process.env });
  if (process.platform === "win32") {
    const systemRoot = environment.SystemRoot || environment.WINDIR || "C:\\Windows";
    const system32 = path.join(systemRoot, "System32");
    const nativeTar = path.join(system32, "tar.exe");
    if (!statFile(nativeTar)) {
      process.stderr.write(`Windows package publishing requires the native tar.exe at ${nativeTar}.\n`);
      rmSync(workspace, { recursive: true, force: true });
      process.exitCode = 1;
      return;
    }
    const nodeDirectory = path.dirname(process.execPath);
    prependWindowsPath(environment, system32, nodeDirectory);
  }

  const child = spawn(process.execPath, [selected.helperPath, "--project-id", selected.projectId], {
    cwd: workspace,
    env: environment,
    stdio: ["pipe", "pipe", "inherit"],
    windowsHide: true,
  });

  const decoder = new StringDecoder("utf8");
  let pending = "";
  child.stdout.on("data", (chunk) => {
    pending += decoder.write(chunk);
    let newline;
    while ((newline = pending.indexOf("\n")) !== -1) {
      const line = pending.slice(0, newline).replace(/\r$/, "");
      printHelperOutput(line);
      pending = pending.slice(newline + 1);
    }
  });
  child.once("error", () => {
    process.stderr.write("Não foi possível iniciar o helper oficial do Sites.\n");
    process.exitCode = 1;
  });
  child.once("close", (code, signal) => {
    pending += decoder.end();
    if (pending) printHelperOutput(pending, "");

    const remaining = readdirSync(workspace);
    if (remaining.length === 0) {
      rmSync(workspace, { recursive: true, force: false });
    } else {
      process.stderr.write(`Workspace preservado para continuar ou recuperar o checkout: ${workspace}\n`);
    }
    if (signal) process.kill(process.pid, signal);
    else process.exitCode = code ?? 1;
  });

  child.stdin.end(`${input}\n`);
}

main().catch((error) => {
  process.stderr.write("O workflow do Sites não pôde ser preparado.\n");
  process.exitCode = 1;
});
