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
export const ChevronLeftIcon = () => <StrokeGlyph d="m10 4-4 4 4 4" />;
export const ChevronRightIcon = () => <StrokeGlyph d="m6 4 4 4-4 4" />;
export const CloseIcon = () => <StrokeGlyph d="m4 4 8 8M12 4l-8 8" />;
export const MinusIcon = () => <StrokeGlyph d="M3.5 8h9" />;
export const PlusIcon = () => <StrokeGlyph d="M8 3.5v9M3.5 8h9" />;
export const UploadIcon = () => <StrokeGlyph d="M8 11V3.5M5 6.5 8 3.5l3 3M2.5 11.5v1.5h11v-1.5" />;
export const CalendarIcon = () => (
  <svg {...glyphProps}>
    <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
    <path d="M5.5 2v3M10.5 2v3M2.5 7h11" />
  </svg>
);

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

export function InfoIcon() {
  return (
    <svg {...glyphProps}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.5v3.5M8 5h.01" />
    </svg>
  );
}

export function SuccessIcon() {
  return (
    <svg {...glyphProps}>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.5 8.25 1.75 1.75 3.5-3.75" />
    </svg>
  );
}

export function WarningIcon() {
  return (
    <svg {...glyphProps}>
      <path d="M8 2.25 14 13H2L8 2.25ZM8 6.25v3M8 11h.01" />
    </svg>
  );
}

export function DangerIcon() {
  return (
    <svg {...glyphProps}>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5" />
    </svg>
  );
}
