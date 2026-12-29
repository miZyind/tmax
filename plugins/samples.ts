import { createReadStream } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { Plugin } from 'vite';

interface Options {
  module: string;
  folder: string;
}

const UNSAFE = /[^\w.-]/gu;

export function samples({ module, folder }: Options): Plugin {
  const virtual = `\0${module}`;
  const route = `/@${module.replace(UNSAFE, '-')}`;
  let directory = '';
  let isBuild = false;

  return {
    name: 'samples',
    configResolved({ root, command }) {
      directory = resolve(root, folder);
      isBuild = command === 'build';
    },
    configureServer({ middlewares }) {
      middlewares.use(route, (request, response, next) => {
        const [path] = (request.url ?? '').split('?');
        const name = decodeURIComponent(path.slice(1));

        readdir(directory).then((names) => {
          if (names.includes(name)) {
            createReadStream(resolve(directory, name)).pipe(response);
          } else {
            next();
          }
        }, next);
      });
    },
    resolveId(source) {
      return source === module ? virtual : null;
    },
    async load(id) {
      if (id !== virtual) {
        return null;
      }

      const names = (await readdir(directory)).sort();
      const urls = await Promise.all(
        names.map(async (name) => {
          if (!isBuild) {
            return JSON.stringify(`${route}/${encodeURIComponent(name)}`);
          }

          const reference = this.emitFile({
            type: 'asset',
            name: name.replace(UNSAFE, '_'),
            source: await readFile(resolve(directory, name)),
          });

          return `import.meta.ROLLUP_FILE_URL_${reference}`;
        }),
      );
      const entries = names.map(
        (name, index) => `${JSON.stringify(name)}: ${urls[index]}`,
      );

      return `export const samples = { ${entries.join(', ')} };`;
    },
  };
}
