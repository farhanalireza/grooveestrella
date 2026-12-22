import CountryFlag from '../../src/components/CountryFlag';
// app/(tabs)/explore.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addRecent, chartArtists, chartUrl, genres, historyKey, picks } from '../../src/services/discovery';
import { StorageService } from '../../src/services/storage';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import { useTheme } from '../../src/context/ThemeContext';
import { COLORS, FONTS } from '../../src/constants/theme';
import { ApiService } from '../../src/services/api';
import GlassCard from '../../src/components/GlassCard';
import LiquidPill from '../../src/components/LiquidPill';
import GrooveLoader from '../../src/components/GrooveLoader';
import TrackCard from '../../src/components/TrackCard';
import AlbumCard from '../../src/components/AlbumCard';
import ArtistCard from '../../src/components/ArtistCard';
import PlaylistCard from '../../src/components/PlaylistCard';

const CATEGORIES = [
  { id: 'track', label: 'Songs', icon: 'musical-notes' },
  { id: 'artist', label: 'Artists', icon: 'people' },
  { id: 'album', label: 'Albums', icon: 'disc' },
  { id: 'playlist', label: 'Playlists', icon: 'list' },
];

export default function ExploreScreen() {
  const { colors, isDark } = useTheme();
  const params = useLocalSearchParams();
  const [searchTerm, setSearchTerm] = useState(params.q ? String(params.q) : '');
  const [activeCategory, setActiveCategory] = useState('track');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const [genre, setGenre] = useState(false);
  const [recent, setRecent] = useState([]);
  const [trending, setTrending] = useState([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(historyKey).then(raw => {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved)) setRecent(saved);
    }).catch(() => {});
    fetch(chartUrl).then(res => res.json()).then(data => setTrending(chartArtists(data))).catch(() => {});
  }, []);

  function search(text, type, byGenre = false) {
    setSearchTerm(text);
    setActiveCategory(type);
    setGenre(byGenre);
  }

  useEffect(() => {
    if (params.q) search(String(params.q), 'track');
  }, [params.q]);

  useEffect(() => {
    const query = searchTerm.trim();
    setResults([]);
    setFailed(false);
    setLoading(!!query);
    if (!query) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        let items;
        if (activeCategory === 'playlist') {
          const lists = await Promise.all([StorageService.getCustomPlaylists(), StorageService.getSavedPlaylists()]);
          items = lists.flat().filter(item => (item.name || item.title || '').toLowerCase().includes(query.toLowerCase()));
        } else {
          items = await ApiService.searchCatalog(genre ? 'tag:"' + query + '"' : query, activeCategory, 20);
        }
        if (active) setResults(items || []);
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  }, [activeCategory, searchTerm, genre]);

  function saveHistory(list) {
    setRecent(list);
    AsyncStorage.setItem(historyKey, JSON.stringify(list)).catch(() => {});
  }

  function remember(item) {
    if (!item || activeCategory === 'playlist') return;
    saveHistory(addRecent(recent, {
      query: searchTerm.trim(), type: activeCategory, genre,
      title: item.title || item.name, image: item.image || item.coverArt || item.url,
    }));
  }

  const renderItem = ({ item }) => {
    const onOpen = () => remember(item);
    if (activeCategory === 'artist') return <ArtistCard artist={item} onOpen={onOpen} layout="grid" />;
    if (activeCategory === 'album') return <AlbumCard album={item} onOpen={onOpen} layout="grid" />;
    if (activeCategory === 'playlist') return <PlaylistCard playlist={item} onPress={() => router.push('/playlist/' + item.id)} />;
    return <TrackCard track={item} onOpen={onOpen} layout="list" />;
  };

  const isGrid = activeCategory === 'album' || activeCategory === 'artist';
  const heading = { fontFamily: FONTS.display, color: colors.text, fontSize: 21, fontWeight: '800' };
  const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 10 };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      {/* Search Header */}
      <View style={styles.header}>
        <Animated.View entering={FadeInDown.duration(400)}>
          <Text style={{ ...heading, fontSize: 34, marginBottom: 12 }}>Explore</Text>
          <GlassCard style={[styles.searchCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <View style={styles.searchInner}>
              <Ionicons
                name="search"
                size={18}
                color={colors.textSecondary}
                style={styles.searchIcon}
              />
              <TextInput
                style={[styles.input, { color: colors.text }]}
                placeholder="Search tracks, artists, albums..."
                placeholderTextColor={isDark ? 'rgba(255, 242, 223, 0.45)' : 'rgba(84, 30, 48, 0.45)'}
                value={searchTerm}
                onChangeText={text => search(text, activeCategory)}
                onSubmitEditing={() => remember(results[0])}
                returnKeyType="search"
                autoCapitalize="none"
              />
              {searchTerm.length > 0 && (
                <Pressable onPress={() => {
                  Haptics.selectionAsync();
                  search('', activeCategory);
                }} style={styles.clearBtn} hitSlop={10}>
                  <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>
          </GlassCard>
        </Animated.View>

        {/* Category Selector Pills */}
        <Animated.ScrollView
          entering={FadeInDown.duration(400).delay(100)}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}
        >
          {CATEGORIES.map((cat) => (
            <LiquidPill
              key={cat.id}
              label={cat.label}
              icon={cat.icon}
              active={activeCategory === cat.id}
              onPress={() => search(searchTerm, cat.id, genre && cat.id === activeCategory)}
            />
          ))}
        </Animated.ScrollView>
      </View>

      {/* Main Results Body */}
      {!searchTerm.trim() ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 135, gap: 16 }}>
          {!!recent.length && <>
            <View style={{ ...row, justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={heading}>Recent searches</Text>
              <Pressable onPress={() => saveHistory([])} hitSlop={8}><Text style={{ fontFamily: FONTS.body, color: colors.accent }}>Clear history</Text></Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {recent.map(item => <Pressable key={item.type + item.query} onPress={() => search(item.query, item.type, item.genre)}
                style={{ width: 94, alignItems: 'center', marginRight: 8, gap: 5 }}>
                <Image source={{ uri: item.image }} style={{ width: 80, height: 80, backgroundColor: colors.surface, borderRadius: item.type === 'artist' ? 40 : 14 }} />
                <Text numberOfLines={1} style={{ fontFamily: FONTS.bodyBold, color: colors.text, fontWeight: '700' }}>{item.query}</Text>
                <Text numberOfLines={1} style={{ fontFamily: FONTS.body, color: colors.textSecondary, fontSize: 12 }}>{item.title}</Text>
              </Pressable>)}
            </ScrollView>
          </>}
          <Text style={heading}>{trending.length ? 'Trending artists' : 'Artists to discover'}</Text>
          <View style={row}>
            {(trending.length ? trending : picks).map((name, index) => <Pressable key={name}
              onPress={() => search(name, 'artist')} style={{ ...styles.suggestChip, backgroundColor: colors.surface }}>
              <Text style={{ fontFamily: FONTS.body, color: colors.accent }}>{trending.length ? index + 1 : '✦'}  </Text>
              <Text style={{ fontFamily: FONTS.bodySemiBold, color: colors.text, fontWeight: '600' }}>{name}</Text>
            </Pressable>)}
          </View>
          {!!trending.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary, fontSize: 12 }}>Apple Music’s most played songs</Text>
            <CountryFlag country="US" />
          </View>}
          <Text style={heading}>Explore by genre</Text>
          <View style={{ ...row, justifyContent: 'space-between' }}>
            {genres.map(([label, from, to]) => <Pressable key={label} style={{ width: '48%' }} onPress={() => search(label, 'artist', true)}>
              <LinearGradient colors={[from, to]} start={{x:0,y:0}} end={{x:1,y:1}} style={{ overflow:'hidden', height:94, padding:14, justifyContent:'center', borderRadius:18 }}>
                <Ionicons name="disc-outline" size={116} color="#ffffff38" style={{ position: 'absolute', bottom: -38, right: -28 }} />
                <Text style={{ fontFamily: FONTS.body, fontWeight:'800', color:'#fff', fontSize:17 }}>{label}</Text>
              </LinearGradient>
            </Pressable>)}
          </View>
        </ScrollView>
      ) : loading ? (
        <View style={styles.loaderCenter}>
          <GrooveLoader size={40} text="Searching catalog..." />
        </View>
      ) : results.length === 0 ? (
        <Animated.View entering={FadeIn.duration(240)} style={styles.emptyCenter}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{failed ? 'Search unavailable' : 'No matches'}</Text>
          <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>
            {activeCategory === 'playlist' ? 'Search your saved and custom playlists.' : 'Try another search or category.'}
          </Text>
        </Animated.View>
      ) : (
        <Animated.FlatList
          entering={FadeIn.duration(240)}
          keyboardShouldPersistTaps="handled"
          key={activeCategory}
          data={results}
          keyExtractor={(item, index) => item.id || `res-${index}`}
          numColumns={isGrid ? 2 : 1}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContainer,
            isGrid && styles.gridListContainer,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode="on-drag"
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  searchCard: {
    borderRadius: 36,
    marginBottom: 12,
    elevation: 5,
  },
  searchInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  searchIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontFamily: FONTS.bodyMedium,
    fontWeight: '500',
    paddingVertical: 10,
  },
  clearBtn: {
    padding: 6,
  },
  categoryRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    paddingRight: 16,
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 110, // Avoid bottom tab bar
  },
  gridListContainer: {
    paddingHorizontal: 10,
  },
  loaderCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 60,
  },
  emptyCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 80,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: FONTS.display,
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    fontFamily: FONTS.body,
    textAlign: 'center',
    lineHeight: 20,
  },
  suggestSection: {
    marginTop: 28,
    alignItems: 'center',
    width: '100%',
  },
  suggestTitle: {
    fontSize: 11,
    fontWeight: '800',
    fontFamily: FONTS.display,
    color: '#8992A5',
    letterSpacing: 1.5,
    marginBottom: 14,
  },
  suggestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  suggestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  suggestChipText: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: FONTS.bodySemiBold,
    color: '#F4F7FF',
  },
});
