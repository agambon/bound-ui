// Inline SVG glyphs: production CSP forbids `data:` images, and currentColor keeps them theme and forced-colors aware.
const glyphProps = {
  'aria-hidden': true,
  focusable: false,
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function StrokeGlyph({ d }: { readonly d: string }) {
  return (
    <svg {...glyphProps}>
      <path d={d} />
    </svg>
  );
}

export const CheckIcon = () => <StrokeGlyph d="m3 8.5 3.5 3.5L13 4.5" />;
export const ChevronDownIcon = () => <StrokeGlyph d="m4 6 4 4 4-4" />;
export const CloseIcon = () => <StrokeGlyph d="m4 4 8 8M12 4l-8 8" />;
export const MinusIcon = () => <StrokeGlyph d="M3.5 8h9" />;
export const PlusIcon = () => <StrokeGlyph d="M8 3.5v9M3.5 8h9" />;

export function RadioDotIcon() {
  return (
    <svg {...glyphProps} stroke="none" fill="currentColor">
      <circle cx="8" cy="8" r="3.5" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg {...glyphProps}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="m10.5 10.5 3 3" />
    </svg>
  );
}
