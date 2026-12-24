export interface DatabaseUrlParts {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
}

export function buildDatabaseUrl(parts: DatabaseUrlParts): string {
  const host =
    parts.host.includes(':') && !parts.host.startsWith('[')
      ? `[${parts.host}]`
      : parts.host;
  const user = encodeURIComponent(parts.user);
  const password = encodeURIComponent(parts.password);
  const name = encodeURIComponent(parts.name);

  return `postgres://${user}:${password}@${host}:${parts.port}/${name}`;
}
