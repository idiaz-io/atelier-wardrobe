interface BrandMarkProps {
  size?: number;
}

export function BrandMark({ size = 28 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="brand-seal"
    >
      <rect width="64" height="64" rx="6" fill="#141311" />
      <rect
        x="5.5"
        y="5.5"
        width="53"
        height="53"
        rx="3"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1.25"
      />
      {/* Stylized architectural hanger-hook arch forming the monogram A */}
      <path
        d="M28.6 17.2C28.6 15.1 30.1 13.6 32 13.6C33.9 13.6 35.4 15.1 35.4 17C35.4 18.8 34 19.9 32 21.1V23.4"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M17.5 47.5L32 22.8L46.5 47.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M23.5 39.2H40.5"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
