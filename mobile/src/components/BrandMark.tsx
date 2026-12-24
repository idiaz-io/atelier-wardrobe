import Svg, { Path, Rect } from 'react-native-svg';

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Rect width={64} height={64} rx={16} fill="#121211" />
      <Path
        d="M28.4 18.2C28.4 15.9 30 14.2 32 14.2C34 14.2 35.6 15.9 35.6 17.9C35.6 19.8 34.1 21 32 22.3V24.6"
        stroke="#FFFFFF"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Path
        d="M18.6 47.4L32 24.1L45.4 47.4"
        stroke="#FFFFFF"
        strokeWidth={2.3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M24 39.4H40"
        stroke="#FFFFFF"
        strokeWidth={1.9}
        strokeLinecap="round"
      />
    </Svg>
  );
}
