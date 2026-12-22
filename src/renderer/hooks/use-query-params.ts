import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useSearch } from 'wouter';

const read = <T extends Record<string, string>>(
  search: string,
  defaults: T
): T => {
  const query = new URLSearchParams(search);

  return Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [
      key,
      query.get(key) || fallback
    ])
  ) as T;
};

const write = (values: Record<string, string>): string =>
  Object.entries(values)
    .filter(([, value]) => value !== '')
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value).replace(
          /%3A|%3B|%2C/g,
          decodeURIComponent
        )}`
    )
    .join('&');

/** Syncs a fixed set of string query params with the current URL, leaving other params alone. */
export function useQueryParams<T extends Record<string, string>>(
  defaults: T
): [T, (patch: Partial<T>) => void] {
  const [location, navigate] = useLocation();
  const search = useSearch();

  const [params, setParams] = useState(() => read(search, defaults));

  const skip = useRef(false);

  const update = useCallback(
    (patch: Partial<T>) => {
      setParams((state) => {
        const values = { ...state, ...patch };
        const query = new URLSearchParams(search);

        for (const key in defaults) query.delete(key);

        const parts = [write(values), query.toString()]
          .filter(Boolean)
          .join('&');

        skip.current = true;
        navigate(parts ? `${location}?${parts}` : location);
        return values;
      });
    },
    [location, search, navigate, defaults]
  );

  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      return;
    }
    setParams(read(search, defaults));
  }, [search, defaults]);

  return [params, update];
}
