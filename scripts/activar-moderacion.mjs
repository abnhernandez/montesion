// Ampliación mínima del tipo en el proyecto existente. No sustituye el verificador.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
const file = ["lib", "src/lib"]
  .map((dir) => dir + "/biometric/operation-types.ts")
  .find((f) => existsSync(f));
if (!file)
  throw Error("No se encontró el tipo OperationKind en lib/biometric.");
const old = readFileSync(file, "utf8");
const pattern =
  /(export\s+type\s+OperationKind\s*=\s*)((?:\|?\s*["'][\w.-]+["']\s*)+)/;
const match = old.match(pattern);
if (!match || !match[2].includes("profile.confirm"))
  throw Error('Añade manualmente | "community.moderate" a OperationKind.');
if (!match[2].includes("community.moderate")) {
  const next = old.replace(
    pattern,
    (_, prefix, values) =>
      prefix +
      '"community.moderate" | ' +
      values.trimStart().replace(/^\|\s*/, ""),
  );
  writeFileSync(file, next);
}
console.log("OperationKind incluye community.moderate");
