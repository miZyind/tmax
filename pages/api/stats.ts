/* eslint-disable no-sequences */
import { env, waitUntil } from 'cloudflare:workers';
import XMLBuilder from 'fast-xml-builder';

import {
  STATS_KEY,
  type StatsUser,
  isStatsUser,
  refreshStats,
} from '@/lib/stats';

import type { Handler } from '@/lib/model';

interface PLang {
  name: string;
  color: string;
  size: number;
}

const BG = '#1f2430';
const BG_BOX = '#30363d';
const FG_NATIVE = '#3182ce';
const FG_FLUENT = '#e53e3e';
const LANG_FALLBACK_COLOR = '#8b949e';
const IGNORED_NODES = ['Mathematica', 'JavaScript', 'CSS'];
const KV_TIMEOUT = 2000;
const EMPTY_SIZE = 0;
const FIRST_LANG = 0;
const MAX_LANGS = 6;
const CACHE_CONTROL = 'public, max-age=3600';
const PLACEHOLDER_CACHE_CONTROL = 'public, max-age=60';
const XML_OPTIONS = {
  suppressEmptyNode: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@',
};
let refreshing: Promise<void> | null = null;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out after ${ms}ms`)),
      ms,
    );

    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

function refreshInBackground() {
  refreshing ??= refreshStats(env.STATS, env.GH_TOKEN)
    .catch(() => undefined)
    .finally(() => {
      refreshing = null;
    });
  waitUntil(refreshing);
}

async function loadStats(): Promise<StatsUser | null> {
  try {
    const user: unknown = await withTimeout(
      env.STATS.get(STATS_KEY, 'json'),
      KV_TIMEOUT,
    );

    if (isStatsUser(user)) {
      return user;
    }

    refreshInBackground();

    return null;
  } catch {
    return null;
  }
}

function renderPlaceholder(): string {
  return new XMLBuilder(XML_OPTIONS).build({
    svg: {
      '@xmlns': 'http://www.w3.org/2000/svg',
      '@width': 1000,
      '@height': 263,
      rect: { '@rx': 15, '@width': '100%', '@height': '100%', '@fill': BG },
      text: {
        '@x': '50%',
        '@y': '50%',
        '@fill': '#fff',
        '@font-family': 'Sans-Serif',
        '@font-size': 18,
        '@text-anchor': 'middle',
        '@dominant-baseline': 'central',
        '#text': 'Stats are being refreshed, check back in a minute.',
      },
    },
  });
}

function render(data: StatsUser): string {
  return new XMLBuilder(XML_OPTIONS).build({
    svg: {
      '@xmlns': 'http://www.w3.org/2000/svg',
      '@width': 1000,
      '@height': 263,
      style: {
        '#text': `
            .nlang { fill: #fff; font: 12px Sans-Serif }
            .stat { fill: #fff; font: 12px Sans-Serif }
            .rank { font: 800 24px Sans-Serif }
            .plang-title { fill: #f4cd7c; font: 600 18px Sans-Serif }
            .plang-name { fill: #fff; font: 400 11px Sans-Serif }
            .ani { animation-timing-function: ease-in-out; animation-fill-mode: forwards }
            .ani-c { filter: grayscale(100%); animation-name: ani-c; animation-duration: 1s }
            .ani-o { opacity: 0; animation-name: ani-o; animation-duration: 1s }
            #mask rect { width: 0; animation: ani-s 1s ease-in-out forwards }
            @keyframes ani-c { to { filter: grayscale(0%) } }
            @keyframes ani-o { to { opacity: 1 } }
            @keyframes ani-s { to { width: 100% } }
          `,
      },
      defs: {
        radialGradient: {
          '@id': 'rank',
          stop: [
            {
              '@offset': 0,
              '@stop-color': '#f4cd7cff',
              animate: {
                '@attributeName': 'stop-color',
                '@to': '#f4cd7c00',
                '@dur': '1s',
                '@fill': 'freeze',
              },
            },
            {
              '@offset': 1,
              '@stop-color': '#f4cd7c00',
              animate: {
                '@attributeName': 'stop-color',
                '@to': '#f4cd7cff',
                '@dur': '1s',
                '@fill': 'freeze',
              },
            },
          ],
        },
      },
      rect: { '@rx': 15, '@width': '100%', '@height': '100%', '@fill': BG },
      g: [
        {
          '@class': 'nlang',
          '@text-anchor': 'middle',
          '@dominant-baseline': 'central',
          path: [
            { '@d': 'M16 16h115v25H16z', '@fill': BG_BOX },
            {
              '@d': 'M131 16h115v25H131z',
              '@fill': FG_NATIVE,
              '@class': 'ani ani-c',
            },
            { '@d': 'M262 16h115v25H262z', '@fill': BG_BOX },
            {
              '@d': 'M377 16h115v25H377z',
              '@fill': FG_NATIVE,
              '@class': 'ani ani-c',
            },
            { '@d': 'M508 16h115v25H508z', '@fill': BG_BOX },
            {
              '@d': 'M623 16h115v25H623z',
              '@fill': FG_FLUENT,
              '@class': 'ani ani-c',
            },
            { '@d': 'M754 16h115v25H754z', '@fill': BG_BOX },
            {
              '@d': 'M869 16h115v25H869z',
              '@fill': FG_FLUENT,
              '@class': 'ani ani-c',
            },
          ],
          text: [
            { '@x': 73.5, '@y': 28.5, '#text': 'MANDARIN' },
            {
              '@x': 188.5,
              '@y': 28.5,
              '#text': 'NATIVE',
              '@class': 'ani ani-o',
            },
            { '@x': 319.5, '@y': 28.5, '#text': 'HOKKIEN' },
            {
              '@x': 434.5,
              '@y': 28.5,
              '#text': 'NATIVE',
              '@class': 'ani ani-o',
            },
            { '@x': 565.5, '@y': 28.5, '#text': 'ENGLISH' },
            {
              '@x': 680.5,
              '@y': 28.5,
              '#text': 'FLUENT',
              '@class': 'ani ani-o',
            },
            { '@x': 811.5, '@y': 28.5, '#text': 'VIETNAMESE' },
            {
              '@x': 926.5,
              '@y': 28.5,
              '#text': 'FLUENT',
              '@class': 'ani ani-o',
            },
          ],
        },
        {
          '@class': 'stat',
          '@dominant-baseline': 'hanging',
          path: { '@d': 'M16 57h476v190H16z', '@fill': BG_BOX },
          text: [
            {
              '@x': 32,
              '@y': 78,
              '#text': 'Total Stars Earned:',
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s',
            },
            {
              '@x': 222,
              '@y': 78,
              '#text': data.repositories.nodes.reduce(
                (v, o) => v + o.stargazerCount,
                0,
              ),
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s',
            },
            {
              '@x': 32,
              '@y': 113,
              '#text': 'Total Commits:',
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.2s',
            },
            {
              '@x': 222,
              '@y': 113,
              '#text': data.commits.totalCommitContributions,
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.2s',
            },
            {
              '@x': 32,
              '@y': 148,
              '#text': 'Total Pull Requests:',
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.4s',
            },
            {
              '@x': 222,
              '@y': 148,
              '#text':
                data.pullRequests.totalCount +
                data.mergedPullRequests.totalCount,
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.4s',
            },
            {
              '@x': 32,
              '@y': 183,
              '#text': 'Total Participated Issues:',
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.6s',
            },
            {
              '@x': 222,
              '@y': 183,
              '#text':
                data.openIssues.totalCount + data.closedIssues.totalCount,
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.6s',
            },
            {
              '@x': 32,
              '@y': 218,
              '#text': 'Total Contributed Repos:',
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.8s',
            },
            {
              '@x': 222,
              '@y': 218,
              '#text': data.repositoriesContributedTo.totalCount,
              '@class': 'ani ani-o',
              '@style': 'animation-duration: 0.2s; animation-delay: 0.8s',
            },
          ],
          g: {
            '@text-anchor': 'middle',
            '@dominant-baseline': 'central',
            circle: {
              '@cx': 377,
              '@cy': 152,
              '@r': 57.5,
              '@fill': 'url(#rank)',
            },
            text: {
              '@class': 'rank ani ani-o',
              '@x': 377,
              '@y': 152,
              '#text': 'A',
            },
          },
        },
        (() => {
          const langs = Object.values(
            data.repositories.nodes
              .filter((node) => node.languages.edges.length)
              .flatMap((node) => node.languages.edges)
              .filter((edge) => !IGNORED_NODES.includes(edge.node.name))
              .reduce<Record<string, PLang | undefined>>(
                (v, { node: { name, color }, size }) => (
                  (v[name] = {
                    name,
                    color: color ?? LANG_FALLBACK_COLOR,
                    size: (v[name]?.size ?? EMPTY_SIZE) + size,
                  }),
                  v
                ),
                {},
              ),
          )
            .filter((lang) => lang !== undefined)
            .sort((a, b) => b.size - a.size)
            .slice(FIRST_LANG, MAX_LANGS);
          const totalSize = langs.reduce(
            (sum, { size }) => sum + size,
            EMPTY_SIZE,
          );
          const { rect, g } = langs.reduce<{
            rect: unknown[];
            g: unknown[];
            percent: number;
          }>(
            (v, { name, color, size }, i) => {
              const xPos = 529 + (i >= 3 ? 225 : 0);
              const yPos = 149 + (i % 3) * 34.7;
              const percent = parseFloat(((size / totalSize) * 100).toFixed(2));

              v.rect.push({
                '@x': i ? `${v.percent.toFixed(2)}%` : undefined,
                '@width': `${percent}%`,
                '@height': 10,
                '@fill': color,
                '@mask': 'url(#mask)',
              });
              v.g.push({
                '@class': 'ani ani-o',
                '@style': `animation-duration: ${(1 / 6).toFixed(2)}s; animation-delay: ${((1 / 6) * i).toFixed(2)}s`,
                circle: {
                  '@cx': xPos,
                  '@cy': yPos,
                  '@r': 5,
                  '@fill': color,
                },
                text: {
                  '@class': 'plang-name',
                  '@x': xPos + 13,
                  '@y': yPos,
                  '@dominant-baseline': 'central',
                  '#text': `${name} ${percent}%`,
                },
              });
              v.percent += percent;

              return v;
            },
            { rect: [], g: [], percent: 0 },
          );

          return {
            '@dominant-baseline': 'hanging',
            path: { '@d': 'M508 57h476v190H508z', '@fill': BG_BOX },
            text: {
              '@class': 'plang-title ani ani-o',
              '@x': 524,
              '@y': 78,
              '#text': 'Most Used Languages',
            },
            svg: {
              '@x': 524,
              '@y': 113,
              '@width': 444,
              mask: {
                '@id': 'mask',
                rect: { '@height': 10, '@fill': '#fff' },
              },
              rect,
            },
            g,
          };
        })(),
      ],
    },
  });
}

export default async function handler(...[, res]: Handler) {
  const user = await loadStats();
  let svg: string | null = null;

  if (user) {
    try {
      svg = render(user);
    } catch {
      svg = null;
    }
  }

  res
    .setHeader(
      'Cache-Control',
      svg === null ? PLACEHOLDER_CACHE_CONTROL : CACHE_CONTROL,
    )
    .setHeader('Content-Type', 'image/svg+xml')
    .setHeader('X-Stats-Source', svg === null ? 'placeholder' : 'kv')
    .send(svg ?? renderPlaceholder());
}
