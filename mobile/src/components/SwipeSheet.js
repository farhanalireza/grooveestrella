import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

export default function SwipeSheet({ onClose, style, children }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(0);
  const height = useSharedValue(0);
  const position = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  // Only the grip owns the gesture. The list keeps its platform scroll physics.
  const pan = Gesture.Pan()
    .onUpdate(event => { y.value = Math.max(0, event.translationY); })
    .onFinalize((event, completed) => {
      if (completed && (y.value > 90 || (y.value > 24 && event.velocityY > 550))) {
        y.value = withTiming(height.value, { duration: 155 }, finished => {
          if (finished) scheduleOnRN(onClose);
        });
      } else {
        y.value = withSpring(0, { damping: 26, stiffness: 320, overshootClamping: true });
      }
    });

  return (
    <GestureHandlerRootView style={styles.root} pointerEvents="box-none">
      <Animated.View accessibilityViewIsModal onAccessibilityEscape={onClose}
        onLayout={event => { height.value = event.nativeEvent.layout.height; }}
        style={[style, styles.panel, { paddingBottom: Math.max(insets.bottom, 14) }, position]}>
        <GestureDetector gesture={pan}>
          <View style={styles.grip}>
            <View style={[styles.line, { backgroundColor: colors.textSecondary }]} />
          </View>
        </GestureDetector>
        {children}
      </Animated.View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%', flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  panel: { width: "100%", borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 0 },
  grip: { height: 36, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  line: { width: 44, height: 5, borderRadius: 5, opacity: 0.55 },
});
