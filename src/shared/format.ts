export const pluralise = (
  count: number,
  singular: string,
  plural = `${singular}s`
): string => (count === 1 ? singular : plural);

export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'custom';
