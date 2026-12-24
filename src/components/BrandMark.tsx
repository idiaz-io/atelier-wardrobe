interface BrandMarkProps {
  size?: number;
  inverted?: boolean;
}

export function BrandMark({ size = 28, inverted = false }: BrandMarkProps) {
  const bg = inverted ? '#FFFFFF' : '#121211';
  const fg = inverted ? '#121211' : '#FFFFFF';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="brand-seal"
    >
      <rect width="64" height="64" rx="16" fill={bg} />
      <path
        d="M28.4 18.2C28.4 15.9 30 14.2 32 14.2C34 14.2 35.6 15.9 35.6 17.9C35.6 19.8 34.1 21 32 22.3V24.6"
        stroke={fg}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M18.6 47.4L32 24.1L45.4 47.4"
        stroke={fg}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 39.4H40"
        stroke={fg}
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </svg>
  );
}
