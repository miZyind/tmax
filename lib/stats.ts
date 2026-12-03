import { Config } from '@/lib/constant';

export const STATS_KEY = 'user';

const STATS_LOGIN = 'miZyind';
const GITHUB_TIMEOUT = 8000;

interface StatsLanguageEdge {
  size: number;
  node: { name: string; color: string | null };
}

interface StatsRepository {
  name: string;
  stargazerCount: number;
  languages: { edges: StatsLanguageEdge[] };
}

export interface StatsUser {
  commits: { totalCommitContributions: number };
  repositoriesContributedTo: { totalCount: number };
  pullRequests: { totalCount: number };
  mergedPullRequests: { totalCount: number };
  openIssues: { totalCount: number };
  closedIssues: { totalCount: number };
  repositories: { totalCount: number; nodes: StatsRepository[] };
}

interface GraphQLResponse {
  data?: { user?: unknown } | null;
  errors?: { message?: string }[];
  message?: string;
}

const QUERY = `#graphql
  query data($name: String!) {
    user(login: $name) {
      commits: contributionsCollection { totalCommitContributions }
      repositoriesContributedTo(first: 1, contributionTypes: [COMMIT, ISSUE, PULL_REQUEST, REPOSITORY]) { totalCount }
      pullRequests(first: 1) { totalCount }
      mergedPullRequests: pullRequests(states: MERGED) { totalCount }
      openIssues: issues(states: OPEN) { totalCount }
      closedIssues: issues(states: CLOSED) { totalCount }
      repositories(first: 100, ownerAffiliations: OWNER) {
        totalCount
        nodes {
          name
          stargazerCount
          languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
            edges { size, node { color name } }
          }
        }
      }
    }
  }
`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function hasCount(value: unknown, key: string): boolean {
  return isRecord(value) && typeof value[key] === 'number';
}

function isStatsLanguageEdge(value: unknown): value is StatsLanguageEdge {
  return (
    isRecord(value) &&
    typeof value.size === 'number' &&
    isRecord(value.node) &&
    typeof value.node.name === 'string' &&
    (typeof value.node.color === 'string' || value.node.color === null)
  );
}

function isStatsRepository(value: unknown): value is StatsRepository {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.stargazerCount === 'number' &&
    isRecord(value.languages) &&
    Array.isArray(value.languages.edges) &&
    value.languages.edges.every(isStatsLanguageEdge)
  );
}

export function isStatsUser(value: unknown): value is StatsUser {
  return (
    isRecord(value) &&
    hasCount(value.commits, 'totalCommitContributions') &&
    hasCount(value.repositoriesContributedTo, 'totalCount') &&
    hasCount(value.pullRequests, 'totalCount') &&
    hasCount(value.mergedPullRequests, 'totalCount') &&
    hasCount(value.openIssues, 'totalCount') &&
    hasCount(value.closedIssues, 'totalCount') &&
    isRecord(value.repositories) &&
    typeof value.repositories.totalCount === 'number' &&
    Array.isArray(value.repositories.nodes) &&
    value.repositories.nodes.every(isStatsRepository)
  );
}

async function fetchStatsUser(token: string): Promise<StatsUser> {
  const response = await fetch(`${Config.GH_API_URL}/graphql`, {
    method: 'POST',
    signal: AbortSignal.timeout(GITHUB_TIMEOUT),
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': Config.USER_AGENT,
    },
    body: JSON.stringify({ query: QUERY, variables: { name: STATS_LOGIN } }),
  });

  if (!response.ok) {
    throw new Error(`GitHub GraphQL responded ${response.status}`);
  }

  const json = await response.json<GraphQLResponse>();

  if (json.errors?.length) {
    throw new Error(
      `GitHub GraphQL errors: ${json.errors.map((error) => error.message ?? 'unknown').join('; ')}`,
    );
  }

  const user = json.data?.user;

  if (!isStatsUser(user)) {
    throw new Error(
      `GitHub GraphQL returned an unexpected shape${json.message ? ` (${json.message})` : ''}`,
    );
  }

  return user;
}

export async function refreshStats(kv: KVNamespace, token: string) {
  const user = await fetchStatsUser(token);

  await kv.put(STATS_KEY, JSON.stringify(user), {
    metadata: {
      refreshedAt: new Date().toISOString(),
      commits: user.commits.totalCommitContributions,
      repos: user.repositories.totalCount,
    },
  });
}
