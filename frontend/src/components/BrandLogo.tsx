'use client';

interface BrandLogoProps {
  size?: number;
}

export function BrandLogo({ size = 18 }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4.5" width="18" height="16.5" rx="3.5" />
      <path d="M8 2.5v3.5" />
      <path d="M16 2.5v3.5" />
      <path d="M3 9.5h18" />
      <path d="M8.8 14.8l2.2 2.2 4.4-4.5" />
    </svg>
  );
}
