import {
  FunctionComponent,
  ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react';
import {
  Combobox,
  Textarea,
  useCombobox,
  type TextareaProps
} from '@mantine/core';

import type { EditorProps } from '@/renderer/components/fields/controls';
import { token } from '@/shared/fields/prompt';

import { filterOptions, useColumnOptions } from './options';

type Props = Pick<EditorProps, 'columns'> &
  Pick<TextareaProps, 'description' | 'inputWrapperOrder' | 'onKeyDown'> & {
    value: string;
    onChange: (value: string) => void;
    label?: string;
    error?: ReactNode;
    placeholder?: string;
    autoFocus?: boolean;
    minRows?: number;
    maxRows?: number;
    maxLength?: number;
    className?: string;
  };

const width = 200;

const measureAnchor = (textarea: HTMLTextAreaElement) => {
  const measureElement = document.createElement('div');
  const marker = document.createElement('span');

  measureElement.className = `${textarea.className} invisible absolute inset-x-0 whitespace-pre-wrap wrap-break-word`;
  marker.textContent = '\u200b';
  measureElement.append(
    textarea.value.slice(0, textarea.selectionStart),
    marker
  );
  textarea.after(measureElement);

  const { offsetTop, offsetLeft, offsetHeight } = marker;

  measureElement.remove();

  return {
    top: offsetTop - textarea.scrollTop,
    left: Math.min(offsetLeft, textarea.offsetWidth - width),
    height: offsetHeight
  };
};

/** Text that names the row's inputs, with `{{` opening them to insert where the cursor is. */
export const Template: FunctionComponent<Props> = ({
  columns,
  value,
  onChange,
  label,
  description,
  inputWrapperOrder,
  error,
  placeholder,
  autoFocus,
  onKeyDown,
  minRows = 4,
  maxRows = 12,
  maxLength = 4000,
  className
}) => {
  const groups = useColumnOptions(columns);
  const combobox = useCombobox({
    onDropdownClose: () => combobox.resetSelectedOption()
  });

  const [search, setSearch] = useState('');
  const [anchor, setAnchor] = useState({ top: 0, left: 0, height: 0 });

  const input = useRef<HTMLTextAreaElement>(null);

  const entries = groups.flatMap(({ items }) => items);
  const tokens = entries.map((entry) =>
    columns.some(({ id }) => token.field(id) === entry.value) &&
    !/[{}\n]/.test(entry.label)
      ? `{{${entry.label}}}`
      : entry.value
  );
  const labels = new Map(
    entries
      .map((entry, index) => [entry.value, tokens[index]] as const)
      .filter(
        ([, label]) => tokens.indexOf(label) === tokens.lastIndexOf(label)
      )
  );
  const lookup = new Map([...labels].map(([option, label]) => [label, option]));
  const text = value.replace(
    token.pattern,
    (match) => labels.get(match) ?? match
  );
  const results = filterOptions(groups, search);

  useEffect(() => {
    combobox.selectFirstOption();
  }, [search, combobox.dropdownOpened]);

  useLayoutEffect(() => {
    if (combobox.dropdownOpened && input.current)
      setAnchor(measureAnchor(input.current));
  }, [value, combobox.dropdownOpened]);

  const replaceLabels = (source: string) =>
    source.replace(/\{\{[^{}\n]+\}\}/g, (match) => lookup.get(match) ?? match);

  const insert = (option: string) => {
    const target = input.current;
    const label = labels.get(option) ?? option;
    const caret = target?.selectionEnd ?? text.length;
    const start = text.slice(0, caret).lastIndexOf('{{');
    const end =
      caret + (text.slice(caret).match(/^[^{}\n]*\}\}/)?.[0].length ?? 0);

    onChange(replaceLabels(text.slice(0, start) + label + text.slice(end)));
    combobox.closeDropdown();

    requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(start + label.length, start + label.length);
    });
  };

  return (
    <Combobox
      store={combobox}
      position='bottom-start'
      width={width}
      onOptionSubmit={insert}
    >
      <Combobox.EventsTarget withKeyboardNavigation={combobox.dropdownOpened}>
        <Textarea
          ref={input}
          data-autofocus={autoFocus || undefined}
          autosize
          label={label}
          description={description}
          inputWrapperOrder={inputWrapperOrder}
          error={error}
          className={className}
          minRows={minRows}
          maxRows={maxRows}
          maxLength={maxLength}
          placeholder={placeholder}
          value={text}
          inputContainer={(children) => (
            <div className='relative'>
              {children}
              <Combobox.DropdownTarget>
                <span className='absolute' style={anchor} />
              </Combobox.DropdownTarget>
            </div>
          )}
          onClick={() => combobox.closeDropdown()}
          onBlur={() => combobox.closeDropdown()}
          onKeyDown={onKeyDown}
          onChange={(e) => {
            const source = e.currentTarget.value;
            const match = source
              .slice(0, e.currentTarget.selectionStart)
              .match(/\{\{([^{}\n]*)$/);

            onChange(replaceLabels(source));
            setSearch(match?.[1] ?? '');

            if (match) combobox.openDropdown();
            else combobox.closeDropdown();
          }}
        />
      </Combobox.EventsTarget>
      <Combobox.Dropdown hidden={!results.length}>
        <Combobox.Options mah={250} className='overflow-y-auto'>
          {results.map(({ group, items }) => (
            <Combobox.Group key={group} label={group}>
              {items.map((item) => (
                <Combobox.Option key={item.value} value={item.value}>
                  {item.label}
                </Combobox.Option>
              ))}
            </Combobox.Group>
          ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
};
