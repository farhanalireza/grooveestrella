import React from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';

export default function ArtworkSkeleton({ portrait = false }) {
  const { colors } = useTheme();
  const fill = { backgroundColor: colors.border };
  return (
    <Animated.View entering={FadeIn.duration(220)} accessible accessibilityLabel="Loading music" style={styles.page}>
      <View style={[styles.art, !portrait && styles.cover, fill]} />
      <View style={[styles.title, fill]} />
      <View style={[styles.subtitle, fill]} />
      {[55, 72, 48, 60].map(width => (
        <View key={width} style={styles.row}>
          <View style={[styles.thumb, fill]} />
          <View style={[styles.line, { width: width + '%' }, fill]} />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', width: '100%' },
  art: { width: '100%', maxWidth: 460, aspectRatio: 1 },
  cover: { width: '68%', borderRadius: 20, marginTop: 64 },
  title: { width: '58%', height: 32, marginTop: 24, borderRadius: 16 },
  subtitle: { width: '36%', height: 14, marginTop: 12, borderRadius: 7, marginBottom: 32 },
  row: { width: '90%', flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  thumb: { width: 44, height: 44, borderRadius: 10, marginRight: 14 },
  line: { height: 14, borderRadius: 8 },
});
