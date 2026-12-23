import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { Plugin, Rolldown } from 'vite';

interface Options {
  worker: string;
  pages: string[];
}

const ASSETS_SLOT = 'const ASSETS = [];';
const VERSION_SLOT = "const VERSION = 'development';";
const VERSION_LENGTH = 16;

function collectAssets(bundle: Rolldown.OutputBundle, pages: string[]) {
  const files = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) {
      return;
    }

    files.add(file);

    const output = bundle[file] as Rolldown.OutputBundle[string] | undefined;

    if (output?.type !== 'chunk') {
      return;
    }

    output.viteMetadata?.importedCss.forEach(visit);
    output.viteMetadata?.importedAssets.forEach(visit);
    output.imports.forEach(visit);

    if (!output.isEntry) {
      output.dynamicImports.forEach(visit);
    }
  };
  const chunks = Object.values(bundle).filter(
    (output) => output.type === 'chunk',
  );

  for (const page of pages) {
    const chunk = chunks.find((output) => output.facadeModuleId === page);

    if (!chunk) {
      throw new Error(`The client build has no chunk for ${page}.`);
    }

    visit(chunk.fileName);
  }

  chunks
    .filter(({ isEntry }) => isEntry)
    .forEach(({ fileName }) => {
      visit(fileName);
    });

  return [...files].sort().map((file) => `/${file}`);
}

function fill(source: string, slot: string, value: string) {
  if (!source.includes(slot)) {
    throw new Error(`The service worker lacks the line "${slot}".`);
  }

  return source.replace(slot, () => value);
}

export function offline({ worker, pages }: Options): Plugin {
  let root = '';
  let publicDir = '';

  return {
    name: 'offline',
    apply: 'build',
    applyToEnvironment: ({ name }) => name === 'client',
    configResolved(config) {
      ({ root, publicDir } = config);
    },
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const assets = JSON.stringify(
          collectAssets(
            bundle,
            pages.map((page) => resolve(root, page)),
          ),
        );
        const version = createHash('sha256')
          .update(assets)
          .digest('hex')
          .slice(0, VERSION_LENGTH);
        const template = await readFile(resolve(publicDir, worker), 'utf8');

        this.emitFile({
          type: 'asset',
          fileName: worker,
          source: fill(
            fill(template, ASSETS_SLOT, `const ASSETS = ${assets};`),
            VERSION_SLOT,
            `const VERSION = '${version}';`,
          ),
        });
      },
    },
  };
}
