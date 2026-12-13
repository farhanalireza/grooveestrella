import EstrellaPicks from '../../src/components/EstrellaPicks';
// app/(tabs)/index.js
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { COLORS, FONTS } from '../../src/constants/theme';
import { ApiService, isUrl } from '../../src/services/api';
import { useTheme } from '../../src/context/ThemeContext';
import GlassCard from '../../src/components/GlassCard';
import GrooveLogo from '../../src/components/GrooveLogo';

export default function HomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async () => {
    const query = inputText.trim();
    if (!query || loading) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setError(null);

    // Flow A: URL conversion
    if (isUrl(query)) {
      setLoading(true);
      try {
        const result = await ApiService.convertUrl(query);
        setLoading(false);
        if (result?.redirectUrl) {
          router.push(result.redirectUrl);
        } else if (result?.id) {
          router.push(`/track/${encodeURIComponent(result.id)}`);
        } else {
          setError('Could not resolve music link. Please check the URL.');
        }
      } catch (err) {
        setLoading(false);
        setError(err.message || 'Failed to convert link. Make sure it is a valid Spotify, YouTube, or Apple Music link.');
      }
    } else {
      // Flow B: Text Music Search - navigate to explore screen
      router.push(`/explore?q=${encodeURIComponent(query)}`);
    }
  };

  const handleClear = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInputText('');
    setError(null);
  };

  const isLink = isUrl(inputText);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardContainer}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Brand mark */}
          <Animated.View
            entering={FadeInDown.duration(600).delay(100)}
            style={styles.brand}
          >
            <GrooveLogo size={44} color={colors.accent} />
          </Animated.View>

          {/* Large Title */}
          <Animated.View
            entering={FadeInDown.duration(650).delay(200)}
            style={styles.titleContainer}
          >
            <Text style={[styles.titleLineOne, { color: colors.text }]}>Find a song.</Text>
            <Text style={[styles.titleLineTwo, { color: colors.accent }]}>Pass it on.</Text>
          </Animated.View>

          {/* Subtitle */}
          <Animated.Text
            entering={FadeInDown.duration(700).delay(300)}
            style={[styles.subtitle, { color: colors.textSecondary }]}
          >
            Search a title or paste a music link. Share it on any platform with a GrooveCard.
          </Animated.Text>

          {/* Search Input Bar */}
          <Animated.View
            entering={FadeInUp.duration(750).delay(400)}
            style={styles.searchBarWrapper}
          >
            <GlassCard elevated style={styles.searchBarCard}>
              <View style={styles.searchBarInner}>
                <Ionicons
                  name="search"
                  size={20}
                  color={colors.textSecondary}
                  style={styles.searchIcon}
                />

                <TextInput
                  style={[styles.textInput, { color: colors.text }]}
                  placeholder="Song title or link"
                  placeholderTextColor={colors.textSecondary}
                  value={inputText}
                  onChangeText={(text) => {
                    setInputText(text);
                    if (error) setError(null);
                  }}
                  editable={!loading}
                  returnKeyType="search"
                  onSubmitEditing={handleSubmit}
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                {inputText.length > 0 && (
                  <Pressable
                    onPress={handleClear}
                    style={styles.clearButton}
                    hitSlop={10}
                  >
                    <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                  </Pressable>
                )}

                <Pressable
                  onPress={handleSubmit}
                  disabled={loading || !inputText.trim()}
                  style={[
                    styles.submitButton,
                    (!inputText.trim() || loading) && styles.submitButtonDisabled,
                  ]}
                >
                  <LinearGradient
                    colors={['#470B24', '#D4A373']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.submitGradient}
                  >
                    <Text style={styles.submitText}>
                      {loading ? 'Routing...' : isLink ? 'Convert' : 'Search'}
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      size={15}
                      color="#FFFFFF"
                      style={{ marginLeft: 4 }}
                    />
                  </LinearGradient>
                </Pressable>
              </View>
            </GlassCard>
          </Animated.View>

          {/* Error Message Card */}
          {error && (
            <Animated.View
              entering={FadeInDown.duration(400)}
              style={styles.errorWrapper}
            >
              <View style={styles.errorCard}>
                <Ionicons name="alert-circle" size={18} color={COLORS.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            </Animated.View>
          )}

          <EstrellaPicks onSearch={term => router.push(`/explore?q=${encodeURIComponent(term)}`)} />

          {/* Featured Quick Suggestions */}
          <Animated.View
            entering={FadeInUp.duration(700).delay(600)}
            style={styles.quickSuggestions}
          >
            <Text style={[styles.suggestionsTitle, { color: colors.textSecondary }]}>POPULAR SEARCHES</Text>
            <View style={styles.suggestionChips}>
              {['Starboy', 'Blinding Lights', 'Midnight City', 'Random Access Memories'].map(
                (term) => (
                  <Pressable
                    key={term}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setInputText(term);
                      router.push(`/explore?q=${encodeURIComponent(term)}`);
                    }}
                    style={[styles.suggestionChip, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                  >
                    <Ionicons name="trending-up" size={12} color={colors.accent} style={{ marginRight: 5 }} />
                    <Text style={[styles.suggestionChipText, { color: colors.textSecondary }]}>{term}</Text>
                  </Pressable>
                )
              )}
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 30,
    paddingBottom: 110, // Avoid bottom tab bar overlap
  },
  brand: {
    marginBottom: 20,
  },
  titleContainer: {
    alignItems: 'center',
    marginBottom: 14,
  },
  titleLineOne: {
    fontSize: 42,
    fontWeight: '900',
    fontFamily: FONTS.display,
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  titleLineTwo: {
    fontSize: 42,
    fontWeight: '900',
    fontFamily: FONTS.display,
    color: '#D4A373',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: FONTS.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: 32,
  },
  searchBarWrapper: {
    width: '100%',
    maxWidth: 420,
    marginBottom: 16,
  },
  searchBarCard: {
    borderRadius: 36,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  searchBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  searchIcon: {
    marginLeft: 6,
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONTS.bodyMedium,
    fontWeight: '500',
    paddingVertical: 10,
    paddingRight: 6,
  },
  clearButton: {
    padding: 6,
    marginRight: 4,
  },
  submitButton: {
    borderRadius: 32,
    overflow: 'hidden',
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 32,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    fontFamily: FONTS.display,
  },
  errorWrapper: {
    width: '100%',
    maxWidth: 420,
    marginBottom: 16,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  errorText: {
    marginLeft: 8,
    flex: 1,
    color: '#F87171',
    fontSize: 12,
    fontWeight: '500',
    fontFamily: FONTS.body,
    lineHeight: 18,
  },
  quickSuggestions: {
    width: '100%',
    alignItems: 'center',
  },
  suggestionsTitle: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: FONTS.display,
    color: 'rgba(137, 146, 165, 0.6)',
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  suggestionChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(232, 168, 124, 0.1)',
    borderColor: 'rgba(232, 168, 124, 0.2)',
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  suggestionChipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    fontFamily: FONTS.bodySemiBold,
  },
});
