import { execFileSync, spawnSync, type SpawnSyncOptionsWithStringEncoding } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { validarSemgrep } from "./validar-semgrep.ts";

const imagenes = {
  gitleaks: "ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f",
  semgrep: "semgrep/semgrep:1.189.0@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40",
};

function analizar(nombre: keyof typeof imagenes, argumentos: string[], entorno: NodeJS.ProcessEnv) {
  const opciones: SpawnSyncOptionsWithStringEncoding = {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, ...entorno },
    maxBuffer: 32 * 1024 * 1024,
  };
  if (process.env.GITHUB_ACTIONS !== "true") {
    const local = spawnSync(nombre, argumentos, opciones);
    if (!local.error || !("code" in local.error) || local.error.code !== "ENOENT") return local;
  }

  const { uid, gid } = userInfo();
  const configuracion = nombre === "gitleaks"
    ? ["--network", "none", "--env", "GITLEAKS_CONFIG_TOML"]
    : ["--env", "SEMGREP_SETTINGS_FILE=/tmp/semgrep-settings.yml",
       "--env", "SEMGREP_LOG_FILE=/tmp/semgrep.log"];
  return spawnSync("docker", [
    "run", "--rm", "--user", `${uid}:${gid}`,
    "--volume", `${process.cwd()}:/proyecto:ro`, "--workdir", "/proyecto",
    ...configuracion, "--entrypoint", nombre, imagenes[nombre], ...argumentos,
  ], opciones);
}

function buscarSecretos() {
  const resultado = analizar("gitleaks", [
    "git", "--redact=100", "--no-banner", "--log-opts=--all --full-history -m",
    "--gitleaks-ignore-path", "/dev/null", "--ignore-gitleaks-allow",
    "--report-format", "json", "--report-path", "-", ".",
  ], { GITLEAKS_CONFIG_TOML: "[extend]\nuseDefault = true" });
  if (resultado.error) throw resultado.error;
  // Mostrar únicamente la ubicación de cada hallazgo, nunca el fragmento detectado.
  let hallazgos;
  try {
    hallazgos = JSON.parse(resultado.stdout) ?? [];
  } catch {
    throw new Error("Gitleaks no devolvió un informe JSON válido.");
  }
  if (!Array.isArray(hallazgos)) throw new Error("Informe de Gitleaks inválido.");
  for (const { RuleID, File, StartLine, Commit } of hallazgos) {
    console.log(JSON.stringify({ regla: RuleID, archivo: File, linea: StartLine, commit: Commit }));
  }
  if (resultado.status !== 0 || hallazgos.length) {
    throw new Error("Gitleaks detectó posibles credenciales o no completó la revisión.");
  }
}

function analizarCodigo() {
  // El índice también enumera archivos eliminados al migrar de .js a .ts.
  const archivos = execFileSync("git", [
    "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--",
    "*.html", "*.htm", "*.js", "*.mjs", "*.cjs", "*.ts", "*.tsx",
  ], { encoding: "utf8" }).split("\0").filter(ruta => ruta && existsSync(ruta));
  if (!archivos.length) throw new Error("No hay archivos para analizar.");

  const temporal = mkdtempSync(join(tmpdir(), "semgrep-"));
  try {
    const resultado = analizar("semgrep", [
      "scan", "--config", "p/javascript", "--config", "p/typescript",
      "--config", "r/html.security.plaintext-http-link.plaintext-http-link",
      "--oss-only", "--strict", "--metrics=off", "--disable-version-check", "--disable-nosem",
      "--json", "--", ...archivos.map(ruta => "./" + ruta),
    ], {
      SEMGREP_SETTINGS_FILE: join(temporal, "settings.yml"),
      SEMGREP_LOG_FILE: join(temporal, "semgrep.log"),
    });
    if (resultado.error) throw resultado.error;
    if (resultado.status !== 0) throw new Error("Semgrep no completó el análisis.");
    validarSemgrep(JSON.parse(resultado.stdout), archivos);
  } finally {
    rmSync(temporal, { recursive: true, force: true });
  }
}

process.chdir(join(import.meta.dirname, ".."));
const modo = process.argv[2] ?? "todo";
try {
  if (!["todo", "secretos", "codigo"].includes(modo)) {
    console.error("Uso: node scripts/evaluar.ts [todo|secretos|codigo]");
    process.exitCode = 2;
  }
  if (modo === "todo" || modo === "secretos") buscarSecretos();
  if (modo === "todo" || modo === "codigo") analizarCodigo();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
