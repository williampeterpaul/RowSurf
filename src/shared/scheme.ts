/** Runs in the head before the first paint: the color scheme, as Mantine's ColorSchemeScript sets it. */
export const script = `try {
  const scheme = localStorage.getItem('mantine-color-scheme-value');
  document.documentElement.setAttribute('data-mantine-color-scheme', scheme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : scheme === 'light' ? 'light' : 'dark');
} catch (error) {}`;
