export interface BrandMarkProps {
  className?: string | undefined;
}

/** Rail monogram mark shared by the top navigation bar and site footer. */
export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      width="20"
      height="20"
      fill="none"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="5.5" height="24" rx="1.5" fill="currentColor" />
      <path
        d="M12 4H20C23.314 4 26 6.462 26 9.5C26 12.538 23.314 15 20 15H12V4Z"
        fill="currentColor"
      />
      <path
        d="M12 17H21.5C25.09 17 28 19.462 28 22.5C28 25.538 25.09 28 21.5 28H12V17Z"
        fill="currentColor"
      />
    </svg>
  );
}
