import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('la marca lila se activa al abrir impresión y no duplica eventos ni se anticipa al diálogo', () => {
  const output = execFileSync(process.execPath, [fileURLToPath(new URL('./print-marker-client.cjs', import.meta.url))], { encoding: 'utf8', timeout: 30000 });
  assert.match(output, /PASS cliente/);
});
