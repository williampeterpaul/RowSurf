/** A fixed id for fixtures; `id(1) < id(2)`. */
export const id = (n: number): string =>
  `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
