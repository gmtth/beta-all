export function prependWindowsPath(environment, ...prefixes) {
  const pathKey = Object.keys(environment).find((key) => key.toLowerCase() === "path") ?? "Path";
  const existing = environment[pathKey] ?? environment.PATH ?? "";
  // This helper builds Windows PATH values even when its tests run on Linux.
  environment[pathKey] = [...prefixes, existing].filter(Boolean).join(";");
}
