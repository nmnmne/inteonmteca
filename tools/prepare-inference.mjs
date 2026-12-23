// Publish only the pinned runtime and license. No weights or user prompts in the build.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const src = join(root, 'node_modules/@wllama/wllama');
const {version} = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8'));
if (version !== '4.1.0') throw Error('Check the runtime version in local-model.js');
const dest = join(root, 'assets', 'wllama-' + version);
mkdirSync(dest, {recursive: true});
for (const [source, target] of [
  ['esm/index.min.js', 'index.js'], ['esm/wasm/wllama.wasm', 'wllama.wasm'], ['LICENCE', 'LICENSE.txt']
]) copyFileSync(join(src, source), join(dest, target));
