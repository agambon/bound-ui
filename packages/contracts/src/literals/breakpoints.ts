export const BREAKPOINT_NAMES = ['sm', 'md', 'lg', 'xl'] as const;
export type BreakpointName = (typeof BREAKPOINT_NAMES)[number];

export const BREAKPOINTS: Readonly<Record<BreakpointName, string>> = {
  sm: '40rem',
  md: '48rem',
  lg: '64rem',
  xl: '75rem',
};

export const BREAKPOINT_REM_VALUES: Readonly<Record<BreakpointName, number>> = {
  sm: 40,
  md: 48,
  lg: 64,
  xl: 75,
};
