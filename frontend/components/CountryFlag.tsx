import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import type { CountryCode } from '@/lib/countries';

function starPoints(cx: number, cy: number, radius: number) {
  return Array.from({ length: 10 }, (_, index) => {
    const pointRadius = index % 2 === 0 ? radius : radius * 0.42;
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    return `${cx + Math.cos(angle) * pointRadius},${cy + Math.sin(angle) * pointRadius}`;
  }).join(' ');
}

export function CountryFlag({ countryCode, width = 46, height = 31 }: {
  countryCode: CountryCode;
  width?: number;
  height?: number;
}) {
  return (
    <View style={[styles.flag, { width, height }]}>
      <Svg width="100%" height="100%" viewBox="0 0 30 20">
        {countryCode === 'DE' ? (
          <>
            <Rect width="30" height="6.67" fill="#000000" />
            <Rect y="6.67" width="30" height="6.66" fill="#DD0000" />
            <Rect y="13.33" width="30" height="6.67" fill="#FFCE00" />
          </>
        ) : null}
        {countryCode === 'IT' ? (
          <>
            <Rect width="10" height="20" fill="#009246" />
            <Rect x="10" width="10" height="20" fill="#FFFFFF" />
            <Rect x="20" width="10" height="20" fill="#CE2B37" />
          </>
        ) : null}
        {countryCode === 'SCT' ? (
          <>
            <Rect width="30" height="20" fill="#005EB8" />
            <Path d="M0 0 L4 0 L30 16 L30 20 L26 20 L0 4 Z" fill="#FFFFFF" />
            <Path d="M30 0 L26 0 L0 16 L0 20 L4 20 L30 4 Z" fill="#FFFFFF" />
          </>
        ) : null}
        {countryCode === 'GB' ? (
          <>
            <Rect width="30" height="20" fill="#012169" />
            <Path d="M0 0 L4 0 L30 16 L30 20 L26 20 L0 4 Z" fill="#FFFFFF" />
            <Path d="M30 0 L26 0 L0 16 L0 20 L4 20 L30 4 Z" fill="#FFFFFF" />
            <Path d="M0 0 L2.1 0 L30 17.9 L30 20 L27.9 20 L0 2.1 Z" fill="#C8102E" />
            <Path d="M30 0 L27.9 0 L0 17.9 L0 20 L2.1 20 L30 2.1 Z" fill="#C8102E" />
            <Rect y="6.5" width="30" height="7" fill="#FFFFFF" />
            <Rect x="10" width="10" height="20" fill="#FFFFFF" />
            <Rect y="8.5" width="30" height="3" fill="#C8102E" />
            <Rect x="13" width="4" height="20" fill="#C8102E" />
          </>
        ) : null}
        {countryCode === 'CA' ? (
          <>
            <Rect width="7" height="20" fill="#D80621" />
            <Rect x="7" width="16" height="20" fill="#FFFFFF" />
            <Rect x="23" width="7" height="20" fill="#D80621" />
            <Path d="M15 4 L16.5 7 L19 6 L18.4 9 L21 10 L17.5 11 L18 15 L15 13.5 L12 15 L12.5 11 L9 10 L11.6 9 L11 6 L13.5 7 Z" fill="#D80621" />
          </>
        ) : null}
        {countryCode === 'AU' ? (
          <>
            <Rect width="30" height="20" fill="#012169" />
            <Rect width="12" height="10" fill="#012169" />
            <Path d="M0 0 L2 0 L12 6.7 L12 10 L10 10 L0 3.3 Z" fill="#FFFFFF" />
            <Path d="M12 0 L10 0 L0 6.7 L0 10 L2 10 L12 3.3 Z" fill="#FFFFFF" />
            <Path d="M0 0 L1 0 L12 7.5 L12 8.5 L11 8.5 L0 1 Z" fill="#C8102E" />
            <Path d="M12 0 L11 0 L0 7.5 L0 8.5 L1 8.5 L12 1 Z" fill="#C8102E" />
            <Rect y="3.5" width="12" height="3" fill="#FFFFFF" />
            <Rect x="4.5" width="3" height="10" fill="#FFFFFF" />
            <Rect y="4.3" width="12" height="1.4" fill="#C8102E" />
            <Rect x="5.3" width="1.4" height="10" fill="#C8102E" />
            <Polygon points={starPoints(20, 14, 2.1)} fill="#FFFFFF" />
            <Polygon points={starPoints(25, 16, 1.2)} fill="#FFFFFF" />
            <Polygon points={starPoints(26, 11, 1.1)} fill="#FFFFFF" />
            <Polygon points={starPoints(21, 18, 1)} fill="#FFFFFF" />
          </>
        ) : null}
        {countryCode === 'NG' ? (
          <>
            <Rect width="10" height="20" fill="#008751" />
            <Rect x="10" width="10" height="20" fill="#FFFFFF" />
            <Rect x="20" width="10" height="20" fill="#008751" />
          </>
        ) : null}
        {countryCode === 'GH' ? (
          <>
            <Rect width="30" height="6.67" fill="#CE1126" />
            <Rect y="6.67" width="30" height="6.66" fill="#FCD116" />
            <Rect y="13.33" width="30" height="6.67" fill="#006B3F" />
            <Polygon points={starPoints(15, 10, 3.1)} fill="#000000" />
          </>
        ) : null}
        {countryCode === 'US' ? (
          <>
            <Rect width="30" height="20" fill="#FFFFFF" />
            {[0, 3.08, 6.16, 9.24, 12.32, 15.4, 18.48].map((y) => (
              <Rect key={y} y={y} width="30" height="1.54" fill="#B22234" />
            ))}
            <Rect width="12.5" height="10.8" fill="#3C3B6E" />
            {[1.4, 3.7, 6, 8.3, 10.6].flatMap((x) =>
              [1.5, 3.7, 5.9, 8.1].map((y) => <Circle key={`${x}-${y}`} cx={x} cy={y} r="0.35" fill="#FFFFFF" />),
            )}
          </>
        ) : null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  flag: { borderRadius: 4, overflow: 'hidden' },
});
