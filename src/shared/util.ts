export const isEmpty = (...values: any[]): boolean =>
  values.some((value) => {
    if (
      typeof value == 'function' ||
      typeof value == 'number' ||
      typeof value == 'boolean' ||
      Object.prototype.toString.call(value) === '[object Date]'
    )
      return false;

    if (value == null || value.length === 0) return true;

    if (typeof value == 'object') {
      for (const _ in value) return false;
      return true;
    }

    return false;
  });

export const filterNullish = <T extends Record<string, unknown>>(
  record: T
): T =>
  Object.fromEntries(
    Object.entries(record).filter(
      ([, value]) => value !== undefined && value !== null
    )
  ) as T;

export const pick = <T, K extends keyof T>(
  record: T,
  ...keys: K[]
): Pick<T, K> =>
  keys.reduce(
    (result, key) => ((result[key] = record[key]), result),
    {} as Pick<T, K>
  );

export const omit = <T extends Record<string, any>, K extends keyof T>(
  record: T,
  ...keys: K[]
): Omit<T, K> => {
  const copy = { ...record };
  for (const key of keys) delete copy[key];
  return copy;
};

export const partition = <T>(
  list: T[],
  predicate: (item: T, index: number, list: T[]) => boolean
): [T[], T[]] => {
  const groups: [T[], T[]] = [[], []];
  list.forEach((item, index, items) =>
    groups[predicate(item, index, items) ? 0 : 1].push(item)
  );
  return groups;
};

export const parseJSON = <T = unknown>(
  value: unknown,
  base: T = {} as T
): T => {
  if (value == null) return base;
  if (typeof value !== 'string') return value as T;

  try {
    return JSON.parse(value);
  } catch {
    return base;
  }
};

export const flatten = (
  value: unknown,
  path: string[]
): Array<[string, unknown]> =>
  value !== null && typeof value === 'object'
    ? Object.entries(value).flatMap(([key, child]) =>
        flatten(child, [...path, key])
      )
    : [[path.join('.'), value]];

export const unflatten = (
  entries: Array<[string, unknown]>
): Record<string, unknown> => {
  const result: Record<string, unknown> = Object.create(null);

  for (const [key, value] of entries) {
    const path = key.split('.');
    let target = result;

    for (const part of path.slice(0, -1)) {
      const entry = target[part];

      target = target[part] =
        entry !== null && typeof entry === 'object'
          ? (entry as Record<string, unknown>)
          : Object.create(null);
    }

    target[path[path.length - 1]] = value;
  }

  return result;
};

export const prependHttps = (url: string): string | undefined => {
  if (!url) return undefined;

  const destination = /^(?:f|ht)tps?:\/\//.test(url) ? url : `https://${url}`;

  return destination.replace(/[?#/]$/, '');
};

// An http(s) URL whose host ends in a top-level domain
// e.g., "https://example.com/hook" => true, "https://localhost" => false
export const isWebUrl = (value: string): boolean => {
  try {
    const { protocol, hostname } = new URL(value);
    return /^https?:$/.test(protocol) && /\.[a-z]{2,}$/i.test(hostname);
  } catch {
    return false;
  }
};
