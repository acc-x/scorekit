import assert from 'node:assert/strict';
import test from 'node:test';
import { dependencyReport } from './dependency-report.mjs';

const root = { engines: { node: '>=22 <23' }, packageManager: 'pnpm@10.18.3' };
const web = {
  packageManager: 'pnpm@10.18.3+sha512.example',
  dependencies: { next: '16.0.0', react: '19.0.0', 'react-dom': '19.0.0' },
  devDependencies: { 'eslint-config-next': '16.0.0' },
};
const direct = '/project:web@0.1.0:PRIVATE\n/project/node_modules/react:react@19.0.0';
const all = `${direct}\n${direct}\n/project/node_modules/@example/util:@example/util@1.2.3`;

test('deduplicates versions across workspaces and strips local paths', () => {
  assert.deepEqual(dependencyReport(root, web, '22', direct, all), {
    findings: [],
    direct: ['react@19.0.0'],
    transitive: ['@example/util@1.2.3'],
  });
});

test('reports mismatched React pins on a synthetic manifest change', () => {
  const changed = { ...web, dependencies: { ...web.dependencies, 'react-dom': '19.1.0' } };
  const report = dependencyReport(root, changed, '22', direct, all);
  assert.equal(report.findings.length, 1);
  assert.match(report.findings[0], /react and react-dom/);
});
