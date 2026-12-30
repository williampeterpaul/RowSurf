import type { FunctionComponent } from 'react';
import {
  IconAddressBook,
  IconBolt,
  IconBrandLinkedin,
  IconCategory,
  IconDatabasePlus,
  IconLink,
  IconMailCheck,
  IconMailForward,
  IconMailSearch,
  IconMathFunction,
  IconPencil,
  IconSparkles,
  IconTool,
  IconUserSearch,
  IconWand,
  IconWebhook,
  IconWorld,
  IconWorldSearch,
  type TablerIcon
} from '@tabler/icons-react';

import type { Metadata } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import {
  controls,
  type ControlUI,
  type EditorProps
} from '@/renderer/components/fields/controls';
import type { Type } from '@/shared/fields/types';

import { BlitzEditor } from './blitz';
import { BounceBanEditor } from './bounceban';
import { CompletionEditor } from './completion';
import { DeeplineEditor } from './deepline';
import { FindymailEditor } from './findymail';
import { FormulaEditor } from './formula';
import { HarvestEditor } from './harvest';
import { HeyReachEditor } from './heyreach';
import { HubSpotEditor } from './hubspot';
import { HttpEditor } from './http';
import { IcypeasEditor } from './icypeas';
import { InstantlyEditor } from './instantly';
import { LeadMagicEditor } from './leadmagic';
import { LemlistEditor } from './lemlist';
import { MillionVerifierEditor } from './millionverifier';
import { NeverBounceEditor } from './neverbounce';
import { PlusVibeEditor } from './plusvibe';
import { promptEditor } from './prompt';
import { ProspeoEditor } from './prospeo';
import { SerperEditor } from './serper';
import { SmartleadEditor } from './smartlead';
import { TregEditor } from './treg';
import { WebhookEditor } from './webhook';

/** How a type of column draws a value where the control's text reads worse: as a score's bars, an outcome, or properties opened from it. */
export type CellView = 'score' | 'outcome' | 'properties';

/** How the browser shows and edits a type of column; what the core needs of one is in src/shared/fields/types.ts. */
export type UI = {
  icon: TablerIcon;
  Editor: FunctionComponent<EditorProps> | null;
  /** What a cell's metadata says about its value, on hover. */
  tooltip: (
    metadata: Metadata | null,
    control: Field['control']
  ) => string | undefined;
  /** Its column types' names and how their values show, where its own read better. */
  controls: Partial<
    Record<Field['control'], { label?: string; view?: CellView }>
  >;
  /** Named after what it was made from, its column type fixed. */
  preset: boolean;
  /** How wide its form opens. */
  width: number;
};

const action = {
  tooltip: (metadata) => metadata?.response,
  controls: { boolean: { view: 'outcome' } },
  preset: true,
  width: 400
} satisfies Partial<UI>;

const enrichment = {
  tooltip: () => undefined,
  controls: { json: { view: 'properties' } },
  preset: true,
  width: 400
} satisfies Partial<UI>;

export const ui: Record<Field['type'], UI> = {
  decision: {
    icon: IconCategory,
    Editor: promptEditor('Does {{Description}} describe a software company?'),
    tooltip: (metadata) =>
      metadata?.confidence != null
        ? `${Math.round(metadata.confidence * 100)}% confidence score`
        : undefined,
    controls: {
      number: { label: 'Score (0-100)', view: 'score' }
    },
    preset: false,
    width: 300
  },
  research: {
    icon: IconSparkles,
    Editor: promptEditor('What does {{Company}} sell, and who to?'),
    tooltip: (metadata, control) =>
      control === 'object' ? undefined : metadata?.reasoning,
    controls: { object: { view: 'properties' } },
    preset: false,
    width: 300
  },
  completion: {
    icon: IconWand,
    Editor: CompletionEditor,
    tooltip: () => undefined,
    controls: { object: { view: 'properties' } },
    preset: false,
    width: 300
  },
  formula: {
    icon: IconMathFunction,
    Editor: FormulaEditor,
    tooltip: () => undefined,
    controls: {},
    preset: false,
    width: 300
  },
  property: {
    icon: IconLink,
    Editor: null,
    tooltip: () => undefined,
    controls: {},
    preset: false,
    width: 300
  },
  enrichment_treg: {
    ...enrichment,
    icon: IconTool,
    Editor: TregEditor
  },
  enrichment_deepline: {
    ...enrichment,
    icon: IconTool,
    Editor: DeeplineEditor
  },
  enrichment_findymail: {
    ...enrichment,
    icon: IconMailSearch,
    Editor: FindymailEditor
  },
  enrichment_millionverifier: {
    ...enrichment,
    icon: IconMailCheck,
    Editor: MillionVerifierEditor
  },
  enrichment_neverbounce: {
    ...enrichment,
    icon: IconMailCheck,
    Editor: NeverBounceEditor
  },
  enrichment_bounceban: {
    ...enrichment,
    icon: IconMailCheck,
    Editor: BounceBanEditor
  },
  enrichment_leadmagic: {
    ...enrichment,
    icon: IconUserSearch,
    Editor: LeadMagicEditor
  },
  enrichment_prospeo: {
    ...enrichment,
    icon: IconUserSearch,
    Editor: ProspeoEditor
  },
  enrichment_blitz: {
    ...enrichment,
    icon: IconUserSearch,
    Editor: BlitzEditor
  },
  enrichment_icypeas: {
    ...enrichment,
    icon: IconUserSearch,
    Editor: IcypeasEditor
  },
  enrichment_harvest: {
    ...enrichment,
    icon: IconBrandLinkedin,
    Editor: HarvestEditor
  },
  enrichment_serper: {
    ...enrichment,
    icon: IconWorldSearch,
    Editor: SerperEditor
  },
  action_webhook: {
    ...action,
    icon: IconWebhook,
    Editor: WebhookEditor
  },
  action_http: {
    ...action,
    icon: IconWorld,
    Editor: HttpEditor,
    tooltip: () => undefined,
    controls: { json: { view: 'properties' } }
  },
  action_instantly: {
    ...action,
    icon: IconMailForward,
    Editor: InstantlyEditor
  },
  action_smartlead: {
    ...action,
    icon: IconMailForward,
    Editor: SmartleadEditor
  },
  action_heyreach: {
    ...action,
    icon: IconBrandLinkedin,
    Editor: HeyReachEditor
  },
  action_hubspot: {
    ...action,
    icon: IconAddressBook,
    Editor: HubSpotEditor
  },
  action_lemlist: {
    ...action,
    icon: IconMailForward,
    Editor: LemlistEditor
  },
  action_plusvibe: {
    ...action,
    icon: IconMailForward,
    Editor: PlusVibeEditor
  },
  static: {
    icon: IconPencil,
    Editor: null,
    tooltip: () => undefined,
    controls: {},
    preset: false,
    width: 300
  }
};

export const groups: Record<NonNullable<Type['group']>, TablerIcon> = {
  Enrichment: IconDatabasePlus,
  Action: IconBolt
};

/** A control as a type of column has it: the control's own, with the type's names and views over it. */
export const editors = {
  control: (
    type: Field['type'],
    control: Field['control']
  ): ControlUI & { view?: CellView } => ({
    ...controls[control],
    ...ui[type].controls[control]
  })
};
