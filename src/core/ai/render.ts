import { isEmpty } from '@/shared/util';
import YAML from 'yaml';

export const render = (props: Record<string, any>) => {
  const sections = [];

  for (const [key, value] of Object.entries(props)) {
    let text = value;

    if (typeof value === 'object') {
      text = YAML.stringify(value, {
        lineWidth: 0,
        minContentWidth: 0,
        singleQuote: false
      }).trimEnd();
    }

    if (isEmpty(text)) continue;

    sections.push(`${key.toUpperCase()}:\n${text}`);
  }

  return sections.join('\n\n');
};
