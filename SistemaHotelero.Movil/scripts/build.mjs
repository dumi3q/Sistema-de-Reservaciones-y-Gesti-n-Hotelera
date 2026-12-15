import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Angular admite Rollup como alternativa para optimizar los chunks. Se usa en Windows porque
// la política del equipo bloquea el módulo nativo de Rolldown; no se modifica esa política.
const environment = { ...process.env };
if (process.platform === 'win32' && environment.NG_BUILD_CHUNKS_ROLLDOWN === undefined) {
  environment.NG_BUILD_CHUNKS_ROLLDOWN = 'false';
}
const project = fileURLToPath(new URL('../', import.meta.url));
const cli = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
const result = spawnSync(process.execPath, [cli, 'build', ...process.argv.slice(2)], {
  cwd: project,
  env: environment,
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
