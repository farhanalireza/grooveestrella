import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

export default function SwipeSheet({ onClose, style, children }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(0)).current;
  const drag = useMemo(() => {
    function settle() {
      Animated.spring(y, { toValue: 0, damping: 22, stiffness: 260, useNativeDriver: true }).start();
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => y.stopAnimation(),
      onPanResponderMove: (_, { dy }) => y.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dy > 90 || (dy > 24 && vy > 0.55)) onClose();
        settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [onClose, y]);

  return (
    <Animated.View accessibilityViewIsModal onAccessibilityEscape={onClose}
      style={[style, styles.panel, { paddingBottom: Math.max(insets.bottom, 14), transform: [{ translateY: y }] }]}>
      <View {...drag.panHandlers} style={styles.grip}>
        <View style={[styles.line, { backgroundColor: colors.textSecondary }]} />
      </View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 0 },
  grip: { height: 32, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  line: { width: 44, height: 5, borderRadius: 5, opacity: 0.55 },
});
