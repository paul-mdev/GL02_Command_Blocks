import { executer } from './cli/commandes.js';

if (process.argv.length <= 2) {
  console.log('SyncProspect fonctionne !');
} else {
  try {
    const code = await executer(process.argv.slice(2));
    process.exitCode = code;
  } catch (erreur) {
    console.error(erreur.message);
    process.exitCode = erreur.code ?? 3;
  }
}
