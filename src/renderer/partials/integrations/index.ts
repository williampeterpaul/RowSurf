import type { FunctionComponent } from 'react';

import type Integration from '@/shared/entities/integration';

import HttpConnector from './http';
import KeyConnector from './key';

/** What every connect modal is given, whichever provider it connects or edits. */
export type ConnectorProps = {
  provider: string;
  /** The account being edited, or none when one is being connected. */
  integration?: Integration;
  onSubmit: (values: Partial<Integration>) => Promise<Integration>;
  /** Given the account made or saved, or none when the modal was cancelled. */
  onClose: (integration?: Integration) => void;
};

/** The modal a provider is connected with, by its key in the integrations registry: HTTP has its own, the rest take a key. */
export const connector = (
  provider: string
): FunctionComponent<ConnectorProps> =>
  provider === 'HTTP' ? HttpConnector : KeyConnector;
