import React from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import * as flags from 'country-flag-icons/string/3x2';
import { useTheme } from '../context/ThemeContext';

/** @type {Record<string, string>} */
const special = { XW: 'Worldwide', XE: 'Europe', GLOBAL: 'Worldwide', SU: 'Soviet Union', YU: 'Yugoslavia', CS: 'Serbia and Montenegro', DD: 'East Germany' };
const regions = typeof Intl.DisplayNames === 'function'
  ? new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }) : null;

/** @param {{country?: string | null}} props */
export default function CountryFlag({ country }) {
  const { colors } = useTheme();
  const raw = country?.trim().toUpperCase() || 'GLOBAL';
  const code = raw === 'UK' ? 'GB' : raw;
  const svg = /^[A-Z]{2}$/.test(code) && flags[/** @type {keyof typeof flags} */ (code)];
  if (!svg) {
    const label = special[code] || (code?.length === 2 ? 'Unknown' : country || 'Worldwide');
    return <Text style={{ fontSize: 12, color: colors.textSecondary }}>{label}</Text>;
  }
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={regions?.of(code) || code}
      style={{ width: 21, height: 14, borderRadius: 2, overflow: 'hidden' }}>
      <SvgXml xml={svg} width={21} height={14} />
    </View>
  );
}
