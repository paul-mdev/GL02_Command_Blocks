import { executer } from './cli/commandes.mjs';

try {
  process.exitCode = await executer(process.argv.slice(2));
} catch (erreur) {
  console.error(erreur.message);
  process.exitCode = erreur.code ?? 3;
}
