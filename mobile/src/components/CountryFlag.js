import { FONTS } from '../constants/theme';
import React from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import * as flags from 'country-flag-icons/string/3x2';
import { useTheme } from '../context/ThemeContext';
import { placeLabel } from '../services/places';

/** @param {{country?: string | null}} props */
export default function CountryFlag({ country }) {
  const { colors } = useTheme();
  const { name, code, prefix } = placeLabel(country);
  const label = prefix ? `${prefix} ${name}` : name;
  const svg = code && flags[/** @type {keyof typeof flags} */ (code)];
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 5 }}>
      <Text style={{ fontFamily: FONTS.body, flexShrink: 1, fontSize: 12, color: colors.textSecondary }}>{label}</Text>
      {!!svg && <View style={{ width: 21, height: 14, borderRadius: 2, overflow: 'hidden' }}>
        <SvgXml xml={svg} width={21} height={14} />
      </View>}
    </View>
  );
}
