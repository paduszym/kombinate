#!/usr/bin/env node

/*
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 Mateusz Paduszyński
 */
import { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { RegisterHooksOptions } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { tsImport } from 'tsx/esm/api';
import ts from 'typescript';
import yaml from 'yaml';

import { isKombination } from '../lib/index.js';

process.exitCode = await main(process.argv.slice(2));

async function main(argv: string[]) {
  const minNodeVersion = '24.22.0';
  if (!nodeVersionGreaterThan(minNodeVersion)) {
    process.stderr.write(
      `kombinate[error]: Node.js >= ${minNodeVersion} is required (found ${process.versions.node})\n`,
    );
    return 1;
  }

  const [cmd, ...args] = argv;
  if (cmd !== 'build' || args.length > 1) {
    process.stderr.write(`Usage: kombinate build [dir]\n`);
    return 2;
  }

  const [dir = '.'] = args;
  let resources: string[];
  try {
    resources = await build(process.cwd(), dir);
  } catch (err) {
    process.stderr.write(`kombinate[error]: ${errorMessage(err)}\n`);
    return 1;
  }

  for (const resource of resources) {
    process.stdout.write(`---\n${resource}`);
  }
  return 0;
}

async function build(cwd: string, dir: string) {
  const kombinationDir = resolve(dir);
  const kombinationFile = join(kombinationDir, 'kombination.ts');
  let kombinationExists: boolean;
  try {
    kombinationExists = (await stat(kombinationFile)).isFile();
  } catch {
    kombinationExists = false;
  }
  if (!kombinationExists) {
    fatal(`unable to find 'kombination.ts' in directory '${kombinationDir}'`);
  }

  const tsconfigFile = ts.findConfigFile(kombinationDir, ts.sys.fileExists);
  if (tsconfigFile === undefined) {
    fatal(`unable to find tsconfig for kombination '${kombinationFile}'`);
  }

  const parsedCommandLine = ts.getParsedCommandLineOfConfigFile(
    tsconfigFile,
    { noEmit: true, skipLibCheck: true },
    {
      ...ts.sys,
      getCurrentDirectory: () => dirname(tsconfigFile),
      onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
        fatal(`unable to parse tsconfig from '${tsconfigFile}': ${message}`);
      },
    },
  );
  if (parsedCommandLine === undefined) {
    fatal(`unable to parse tsconfig from '${tsconfigFile}'`);
  }
  if (parsedCommandLine.errors.length > 0) {
    const message = parsedCommandLine.errors
      .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'))
      .join('\n');
    fatal(`unable to parse tsconfig from '${tsconfigFile}': ${message}`);
  }

  const program = ts.createProgram({
    rootNames: [kombinationFile],
    options: {
      ...parsedCommandLine.options,
      skipLibCheck: true,
      noEmit: true,
    },
  });

  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length > 0) {
    const message = ts.formatDiagnostics(diagnostics, {
      getCanonicalFileName: (file) => file,
      getNewLine: () => ts.sys.newLine,
      getCurrentDirectory: () => cwd,
    });
    fatal(`typecheck failed for kombination '${kombinationFile}':\n${message.trimEnd()}`);
  }

  const { registerHooks } = process.getBuiltinModule('node:module');
  registerHooks(assetsHooksOptions('utf8'));
  registerHooks(assetsHooksOptions('base64'));

  let module: unknown;
  try {
    module = await tsImport(kombinationFile, {
      parentURL: pathToFileURL(kombinationFile).toString(),
      tsconfig: tsconfigFile,
    });
  } catch (err) {
    fatal(`unable to import kombination '${kombinationFile}'`, importErrorStacktrace(kombinationFile, err));
  }
  if (!isModuleWithDefaultExport(module)) {
    fatal(`kombination '${kombinationFile}' doesn't have default export`);
  }
  if (!isKombination(module.default)) {
    fatal(`default export of kombination '${kombinationFile}' is not Kombination`);
  }

  const resources: string[] = [];
  for (const resource of module.default.resources) {
    try {
      resources.push(yaml.stringify(resource, { logLevel: 'silent', sortMapEntries: true }));
    } catch (err) {
      const name = `${resource.apiVersion}/${resource.kind}/${resource.metadata?.name ?? '<anonymous>'}`;
      fatal(`unable to render resource '${name}'`, err);
    }
  }
  return resources;
}

function nodeVersionGreaterThan(minVersion: string) {
  const current = process.versions.node.split('.').map(Number);
  const min = minVersion.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((current[i] ?? 0) !== (min[i] ?? 0)) {
      return (current[i] ?? 0) > (min[i] ?? 0);
    }
  }
  return true;
}

function assetsHooksOptions(encoding: 'utf8' | 'base64'): RegisterHooksOptions {
  return {
    resolve(specifier, context, nextResolve) {
      if (!specifier.endsWith(`?${encoding}`)) {
        return nextResolve(specifier, context);
      }
      const resolved = nextResolve(specifier.slice(0, -encoding.length), context);
      return { ...resolved, url: `${resolved.url}?${encoding}` };
    },
    load(rawUrl, context, nextLoad) {
      const url = new URL(rawUrl);
      if (!url.searchParams.has(encoding)) {
        return nextLoad(rawUrl, context);
      }
      url.searchParams.delete(encoding);
      url.searchParams.delete('tsx-namespace');
      const file = fileURLToPath(url.href);
      let content: string;
      try {
        content = readFileSync(file, encoding);
      } catch (err) {
        fatal(`unable to read asset '${file}'`, err);
      }
      return {
        format: 'module',
        source: `export default ${JSON.stringify(content)};`,
        shortCircuit: true,
      };
    },
  };
}

function isModuleWithDefaultExport(x: unknown): x is { default: unknown } {
  return x !== null && typeof x === 'object' && 'default' in x;
}

function fatal(message: string, cause?: unknown): never {
  throw new Error(message, { cause });
}

function importErrorStacktrace(kombinationFile: string, err: unknown): string {
  if (err instanceof Error) {
    if (err.stack !== undefined) {
      const lines = err.stack.split('\n');
      const stackStart = lines.findIndex((line) => line.indexOf(kombinationFile) !== -1);
      const stack = lines.slice(0, stackStart + 1).join('\n');
      if (err.cause !== undefined) {
        return `${stack}\n[caused by] ${importErrorStacktrace(kombinationFile, err.cause)}`;
      }
      return stack;
    }
    return errorMessage(err);
  }
  return '';
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.cause ? `${err.message}: ${errorMessage(err.cause)}` : err.message;
  }
  try {
    return String(err);
  } catch {
    return '<unknown error>';
  }
}
