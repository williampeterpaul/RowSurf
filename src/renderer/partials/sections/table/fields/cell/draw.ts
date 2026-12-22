import {
  GridCellKind,
  getMiddleCenterBias,
  interpolateColors,
  measureTextCached,
  roundedRect,
  type CustomRenderer,
  type DrawHeaderCallback,
  type ProvideEditorCallbackResult,
  type Theme
} from '@glideapps/glide-data-grid';

import { SelectEditor, TextEditor } from './editors';
import type { Cell, CellVariant, Colors } from './types';

/** The Run button's width, and the gap before it. */
const buttonWidth = 22;
const gap = 4;

/** How much wider than its text a cell variant draws. */
const paddingByVariant: Partial<Record<CellVariant, number>> = {
  check: 16,
  score: 79,
  outcome: 20,
  error: 20,
  running: 16
};

// Measures text where no cell is drawing, as a click on a link is placed.
let context: CanvasRenderingContext2D | undefined;

/** Text cut to `width` with an ellipsis, as the page truncates it; only its first line shows. */
const truncate = (
  ctx: CanvasRenderingContext2D,
  value: string,
  width: number
) => {
  // No more of it than could fit is measured.
  const line = value.split('\n', 1)[0].slice(0, Math.ceil(width / 3));
  const textWidth = measureTextCached(line, ctx, ctx.font).width;

  if (textWidth <= width) return line;

  let end = Math.floor((line.length * width) / textWidth);

  while (end > 0 && ctx.measureText(`${line.slice(0, end)}…`).width > width)
    end--;

  return `${line.slice(0, end)}…`;
};

/** What a click at `x` and `y` in a cell acts on: its Run button, its checkbox, its link, or the properties it opens. */
export const hit = (
  entry: Cell,
  x: number,
  y: number,
  { width, height }: { width: number; height: number },
  theme: Pick<Theme, 'cellHorizontalPadding' | 'baseFontStyle' | 'fontFamily'>
): 'run' | 'check' | 'link' | 'properties' | undefined => {
  const { variant, text, runnable } = entry.data;
  const padding = theme.cellHorizontalPadding;
  const offset = Math.abs(y - height / 2);
  const end = width - padding - (runnable ? buttonWidth + gap : 0);

  if (
    runnable &&
    x > end + gap &&
    x < width - padding &&
    offset < buttonWidth / 2
  )
    return 'run';
  if (variant === 'properties') return 'properties';
  if (variant === 'check')
    return !entry.readonly && Math.abs(x - padding - 8) <= 12 && offset <= 12
      ? 'check'
      : undefined;
  if (variant !== 'link' || offset > 10) return undefined;

  context ??= document
    .createElement('canvas')
    .getContext('2d') as CanvasRenderingContext2D;
  context.font = `${theme.baseFontStyle} ${theme.fontFamily}`;

  const label = truncate(context, text, end - padding);

  return x > padding - 4 &&
    x < padding + measureTextCached(label, context, context.font).width + 4
    ? 'link'
    : undefined;
};

/** Draws the grid's cells in the page's colours, and opens their editors. */
export const renderer = (colors: Colors): CustomRenderer<Cell> => ({
  kind: GridCellKind.Custom,
  isMatch: (entry): entry is Cell =>
    (entry.data as Cell['data']).kind === 'cell',
  // A Run button shows on hover, a link underlines, and both, like a checkbox, take the pointer where a click acts.
  needsHover: ({ data }) => !!data.runnable || data.variant === 'link',
  needsHoverPosition: true,
  draw: (args, entry) => {
    const { ctx, rect, theme, frameTime, spriteManager, hoverX, hoverY } = args;
    const { variant, text, value, stale, runnable } = entry.data;
    const left = rect.x + theme.cellHorizontalPadding;
    const right =
      rect.x +
      rect.width -
      theme.cellHorizontalPadding -
      (runnable ? buttonWidth + gap : 0);
    const middle = rect.y + rect.height / 2;
    const mono = `${theme.baseFontStyle} ${colors.mono}`;
    const target =
      hoverX === undefined || hoverY === undefined
        ? undefined
        : hit(entry, hoverX, hoverY, rect, theme);
    const drawText = (
      line: string,
      x: number,
      color: string,
      font?: string
    ) => {
      ctx.fillStyle = color;
      if (font) ctx.font = font;
      const label = truncate(ctx, line, right - x);
      ctx.fillText(label, x, middle + getMiddleCenterBias(ctx, ctx.font));
      const width = measureTextCached(label, ctx, ctx.font).width;
      if (font) ctx.font = theme.baseFontFull;
      return width;
    };
    const drawIcon = (name: string, x: number) =>
      spriteManager.drawSprite(name, 'normal', ctx, x, middle - 7, 14, theme);

    if (target) args.overrideCursor?.('pointer');
    if (stale) ctx.globalAlpha = 0.5;

    switch (variant) {
      case 'check':
        ctx.beginPath();
        roundedRect(ctx, left, middle - 8, 16, 16, 4);
        ctx.fillStyle = value ? colors.primary : theme.bgCell;
        ctx.fill();
        ctx.lineWidth = value ? 2 : 1;
        ctx.strokeStyle = value ? theme.accentFg : colors.border;

        if (value) {
          ctx.beginPath();
          ctx.moveTo(left + 4.5, middle);
          ctx.lineTo(left + 7, middle + 2.5);
          ctx.lineTo(left + 11.5, middle - 2.5);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }

        ctx.stroke();
        break;
      case 'score': {
        const score = Math.min(Math.max(Number(value), 0), 100);
        const fill = interpolateColors(...colors.score, score / 100);

        for (let i = 0; i < 10; i++) {
          const x = left + i * 7;
          const height = Math.min(Math.max(score / 10 - i, 0), 1) * 16;

          ctx.beginPath();
          roundedRect(ctx, x, middle - 8, 4, 16, 1);
          ctx.fillStyle = colors.border;
          ctx.fill();
          ctx.save();
          ctx.clip();
          ctx.fillStyle = fill;
          ctx.fillRect(x, middle + 8 - height, 4, height);
          ctx.restore();
        }

        ctx.font = mono;
        ctx.fillStyle = theme.textDark;
        ctx.textAlign = 'right';
        ctx.fillText(text, right, middle + getMiddleCenterBias(ctx, mono));
        ctx.textAlign = 'left';
        ctx.font = theme.baseFontFull;
        break;
      }
      case 'outcome':
        drawIcon(value ? 'done' : 'skipped', left);
        drawText(text, left + 20, theme.textDark, mono);
        break;
      case 'error':
        drawIcon('error', left);
        drawText(text, left + 20, colors.red);
        break;
      case 'running': {
        const angle = (frameTime / 120) % (Math.PI * 2);

        drawText(text, left, theme.textMedium);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = colors.border;
        ctx.beginPath();
        ctx.arc(right - 6, middle, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = theme.textMedium;
        ctx.beginPath();
        ctx.arc(right - 6, middle, 5, angle, angle + Math.PI / 2);
        ctx.stroke();
        args.requestAnimationFrame();
        break;
      }
      default: {
        if (!text) {
          ctx.beginPath();
          roundedRect(ctx, left, middle - 0.75, 10, 1.5, 0.75);
          ctx.fillStyle = colors.placeholder;
          ctx.fill();
          break;
        }

        const width = drawText(
          text,
          left,
          variant === 'link'
            ? theme.linkColor
            : variant === 'state'
            ? theme.textMedium
            : theme.textDark,
          variant === 'number' ? mono : undefined
        );

        if (target === 'link')
          ctx.fillRect(left, Math.round(middle + 7), width, 1);
      }
    }

    ctx.globalAlpha = 1;

    if (runnable && args.hoverAmount > 0) {
      ctx.globalAlpha = args.hoverAmount;

      if (target === 'run') {
        ctx.beginPath();
        roundedRect(
          ctx,
          right + gap,
          middle - buttonWidth / 2,
          buttonWidth,
          buttonWidth,
          6
        );
        ctx.fillStyle = colors.hover;
        ctx.fill();
      }

      drawIcon('run', right + gap + (buttonWidth - 14) / 2);
      ctx.globalAlpha = 1;
    }
  },
  measure: (ctx, entry, theme) =>
    ctx.measureText(entry.data.text.split('\n', 1)[0]).width +
    (paddingByVariant[entry.data.variant] ?? 0) +
    (entry.data.runnable ? buttonWidth + gap : 0) +
    theme.cellHorizontalPadding * 2,
  // A typed value's text starts where the cell's does.
  provideEditor: (entry): ProvideEditorCallbackResult<Cell> =>
    entry.data.options
      ? { editor: SelectEditor, disablePadding: true }
      : { editor: TextEditor, styleOverride: { paddingInline: 8.5 } }
});

/** A field column's header as the page drew it: its type's icon, its name cut to fit, whether it runs by itself, and the chevron its menu opens from. */
export const header: DrawHeaderCallback = (
  { ctx, column, rect, theme, menuBounds, spriteManager },
  draw
) => {
  if (!column.icon) return draw();

  const size = theme.headerIconSize;
  const left = rect.x + theme.cellHorizontalPadding;
  const top = rect.y + (rect.height - size) / 2;
  const end = menuBounds.x - (column.indicatorIcon ? size + gap : 0);

  spriteManager.drawSprite(column.icon, 'normal', ctx, left, top, size, theme);
  ctx.fillStyle = theme.textHeader;
  ctx.fillText(
    truncate(ctx, column.title, end - left - size - 6 - gap),
    left + size + 6,
    rect.y + rect.height / 2 + getMiddleCenterBias(ctx, ctx.font)
  );
  if (column.indicatorIcon)
    spriteManager.drawSprite(
      column.indicatorIcon,
      'normal',
      ctx,
      end,
      top,
      size,
      theme
    );
  spriteManager.drawSprite(
    'menu',
    'normal',
    ctx,
    menuBounds.x + (menuBounds.width - size) / 2,
    top,
    size,
    theme
  );
};
