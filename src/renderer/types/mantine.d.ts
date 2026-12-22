import type { Palette } from '@/renderer/theme/palettes';

declare module '@mantine/core' {
  export interface MantineThemeOther {
    palette: Palette;
  }
}
