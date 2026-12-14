import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// pnpm 10 list --parseable --long emits "path:name@version[:PRIVATE]".
// Keep registry packages, dropping project paths and local workspace links.
function packages(rows) {
  const entries = new Set();
  for (const line of rows.split(/\r?\n/)) {
    if (!/[\\/]node_modules[\\/]/.test(line)) continue;
    const spec = line.replace(/:PRIVATE$/, '').split(':').at(-1);
    if (!spec.includes('@')) throw new Error('Unexpected pnpm list format');
    entries.add(spec);
  }
  if (!entries.size) throw new Error('Dependency inventory is empty. Run pnpm install --frozen-lockfile.');
  return entries;
}

export function dependencyReport(root, web, nodeVersion, directRows, allRows) {
  const direct = packages(directRows);
  const all = packages(allRows);
  const findings = [];
  if (nodeVersion !== '22' || root.engines?.node !== '>=22 <23') {
    findings.push('Review Node support in .nvmrc and root engines together (currently Node 22).');
  }
  if (root.packageManager !== 'pnpm@10.18.3' || web.packageManager?.split('+')[0] !== root.packageManager) {
    findings.push('Review the root and web pnpm pins together (currently 10.18.3).');
  }
  const { next, react, 'react-dom': reactDom } = web.dependencies;
  if (!/^\d+\.\d+\.\d+$/.test(next) || web.devDependencies['eslint-config-next'] !== next) {
    findings.push('Pin next and eslint-config-next to the same exact version.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(react) || reactDom !== react) {
    findings.push('Pin react and react-dom to the same exact version.');
  }
  return {
    findings,
    direct: [...direct].sort(),
    transitive: [...all].filter((entry) => !direct.has(entry)).sort(),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const list = (depth) => execFileSync('pnpm', [
    '-r', 'list', '--depth', depth, '--parseable', '--long',
  ], { encoding: 'utf8' });
  const report = dependencyReport(
    JSON.parse(readFileSync('package.json', 'utf8')),
    JSON.parse(readFileSync('apps/web/package.json', 'utf8')),
    readFileSync('.nvmrc', 'utf8').trim(),
    list('0'),
    list('Infinity'),
  );
  console.log(JSON.stringify(report, null, 2));
  if (report.findings.length) process.exitCode = 1;
}
