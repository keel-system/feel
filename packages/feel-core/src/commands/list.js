import pc from 'picocolors';
import { KNOWN_GENERATORS } from '../lib/assets.js';

export function list() {
  console.log(pc.bold('Generadores conocidos:'));
  for (const [tech, pkg] of Object.entries(KNOWN_GENERATORS)) {
    console.log(`  ${tech.padEnd(10)} ${pkg} ${pc.dim(`→ feel-${tech} build specs/<app>`)}`);
  }
}
