import { Image } from '@mantine/core';
import { IconWorld } from '@tabler/icons-react';

import seed from '@/shared/registries/integrations/integrations.json';

/** A provider's logo, or a globe for HTTP, which has none. */
export const ProviderLogo = ({
  provider,
  size
}: {
  provider: string;
  size: number;
}) => {
  const logo = seed.find((i) => i.key === provider)?.logo;

  return logo ? (
    <Image
      alt={provider}
      src={logo}
      w={size}
      h={size}
      flex='none'
      radius='sm'
    />
  ) : (
    <IconWorld size={size} className='shrink-0' />
  );
};
