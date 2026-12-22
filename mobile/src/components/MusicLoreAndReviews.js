// src/components/MusicLoreAndReviews.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { StorageService } from '../services/storage';
import { journalTypes } from './Journal';
import { COLORS, FONTS } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';

export default function MusicLoreAndReviews({
  entityId: id,
  entityType: type,
  entityLabel = null,
  entityTitle: title,
  entityImage: image,
  entityArtist: artist,
  description = null,
  tags = [],

}) {
  const { colors, isDark } = useTheme();
  const [expandedDesc, setExpandedDesc] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [userRating, setUserRating] = useState(0);
  const [userNameInput, setUserNameInput] = useState('');
  const [userCommentInput, setUserCommentInput] = useState('');

  const [saving, setSaving] = useState(false);
  const label = entityLabel || journalTypes[type]?.label || 'Music';

  useEffect(() => {
    let active = true;
    StorageService.getUserReviews().then(rows => {
      if (active) setReviews(rows.filter(row => row.targetType === type && row.targetId === id));
    });
    return () => { active = false; };
  }, [id, type]);

  async function handleSubmitReview() {
    if (saving || !id) return;
    if (!userRating && !userCommentInput.trim()) {
      Toast.show({ type: 'info', text1: 'Choose a rating or write a review' });
      return;
    }
    setSaving(true);
    const entry = {
      id: 'usr-' + Date.now(), createdAt: Date.now(), targetId: id, targetType: type,
      title, image, artist, author: userNameInput.trim() || 'You',
      rating: userRating, comment: userCommentInput.trim(),
    };
    const saved = await StorageService.addUserReview(entry);
    setSaving(false);
    if (!saved) {
      Toast.show({ type: 'error', text1: 'Couldn’t save to your journal' });
      return;
    }
    Haptics.selectionAsync();
    setReviews(previous => [entry, ...previous]);
    setUserCommentInput('');
    setUserRating(0);
    setShowReviewModal(false);
    Toast.show({ type: 'success', text1: 'Saved to your journal on this device' });
  }

  const rated = reviews.filter(row => row.rating > 0);
  const average = rated.length ? (rated.reduce((sum,row) => sum + row.rating, 0) / rated.length).toFixed(1) : null;

  return (
    <View style={styles.container}>
      {tags.length > 0 && (
      <View style={[styles.card, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
        <View style={styles.sectionHeader}>
          <View style={styles.headerTitleRow}>
            <Ionicons name="pricetag-outline" size={14} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>GENRES</Text>
          </View>
          <Text style={[styles.tagCountHeader, { color: colors.textSecondary }]}>{tags.length} tags</Text>
        </View>

        <View style={styles.tagChipsWrap}>
          {tags.map((item, idx) => {
            const label = typeof item === 'string' ? item : item.label || item.name;
            const count = typeof item === 'object' ? item.count : null;
            return (
              <View
                key={idx}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: isDark ? 'rgba(232, 168, 124, 0.12)' : 'rgba(154, 74, 47, 0.1)',
                    borderColor: isDark ? 'rgba(232, 168, 124, 0.3)' : 'rgba(154, 74, 47, 0.25)',
                  },
                ]}
              >
                <Text style={[styles.tagChipText, { color: colors.accent }]}>#{label}</Text>
                {count ? <Text style={[styles.tagChipCount, { color: colors.textSecondary, backgroundColor: colors.border }]}>{count}</Text> : null}
              </View>
            );
          })}
        </View>
      </View>

      )}
      {!!description && (
      <View style={[styles.card, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
        <View style={styles.sectionHeader}>
          <View style={styles.headerTitleRow}>
            <Ionicons name="book-outline" size={14} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
              {label.toUpperCase()} INFORMATION & LORE
            </Text>
          </View>
        </View>

        <Text style={[styles.loreTitle, { color: colors.text }]}>About {title}</Text>
        <Text
          style={[styles.loreBody, !expandedDesc && styles.loreBodyClamped, { color: colors.textSecondary }]}
          numberOfLines={expandedDesc ? undefined : 3}
        >
          {description}
        </Text>

        {description.length > 140 && (
          <TouchableOpacity
            style={styles.expandBtn}
            onPress={() => setExpandedDesc(!expandedDesc)}
          >
            <Text style={[styles.expandBtnText, { color: colors.accent }]}>
              {expandedDesc ? 'Show less' : 'Read full overview >'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      )}
      <View style={{ gap: 14, marginTop: 12 }}>
        <Text style={{ fontFamily: FONTS.bodyBold, color: colors.accent, fontWeight: '700' }}>{label} · On this device</Text>
        <Text style={{ fontFamily: FONTS.display, color: colors.text, fontSize: 24, fontWeight: '800' }}>My journal</Text>
        <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>
          {reviews.length} logged{average ? ' · ' + average + '/10 average' : ''}
        </Text>
        <TouchableOpacity style={{ alignSelf: 'flex-start', backgroundColor: colors.accent, padding: 13, borderRadius: 26 }}
          onPress={() => setShowReviewModal(true)}>
          <Text style={{ fontFamily: FONTS.bodyBold, color: isDark ? '#211320' : '#fff', fontWeight: '700' }}>Rate or review this {label.toLowerCase()}</Text>
        </TouchableOpacity>

        <View style={styles.reviewsList}>
          {reviews.map((rev) => (
            <View key={rev.id} style={[styles.reviewItem, { backgroundColor: isDark ? 'rgba(16, 20, 31, 0.65)' : colors.cardBg, borderColor: colors.border }]}>
              <View style={styles.reviewHeaderRow}>
                <View style={styles.reviewAuthorGroup}>
                  <Text style={[styles.reviewAuthor, { color: colors.text }]}>{rev.author}</Text>
                  {rev.badge ? (
                    <View style={[styles.curatorBadge, { backgroundColor: isDark ? 'rgba(232, 168, 124, 0.15)' : 'rgba(154, 74, 47, 0.12)' }]}>
                      <Ionicons name="checkmark-circle" size={11} color={colors.accent} />
                      <Text style={[styles.curatorBadgeText, { color: colors.accent }]}>{rev.badge}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.reviewMeta}>
                  {rev.rating > 0 && <Text style={{ fontFamily: FONTS.bodyExtraBold, color: colors.accent, fontWeight: '800' }}>{rev.rating}/10</Text>}
                  <Text style={[styles.reviewDate, { color: colors.textSecondary }]}>{new Date(rev.createdAt).toLocaleDateString()}</Text>
                </View>
              </View>

              <Text style={[styles.reviewText, { color: colors.text }]}>{rev.comment || "Rating only"}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Write a Review Modal */}
      <Modal
        visible={showReviewModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReviewModal(false)}
      >
        <View style={styles.reviewModalOverlay}>
          <View style={[styles.reviewModalCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{label} journal</Text>
              <TouchableOpacity onPress={() => setShowReviewModal(false)}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalItemTitle, { color: colors.textSecondary }]}>{title}</Text>

            <View style={styles.ratingPicker}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: FONTS.bodyBold, color: colors.text, fontWeight: '700' }}>Your rating</Text>
                <Text style={{ fontFamily: FONTS.display, color: colors.accent, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                  {userRating ? userRating + '/10' : 'Unrated'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Decrease rating by 0.1"
                  disabled={!userRating} style={{ padding: 10 }} onPress={() => setUserRating((Math.round(userRating * 10) - 1) / 10)}>
                  <Ionicons name="remove" size={22} color={userRating ? colors.text : colors.border} />
                </TouchableOpacity>
                <Slider style={{ flex: 1, height: 44 }} minimumValue={0} maximumValue={10} step={0.1}
                  accessibilityLabel="Your rating" accessibilityValue={{ text: userRating ? userRating + ' out of 10' : 'Unrated' }}
                  minimumTrackTintColor={colors.accent} maximumTrackTintColor={colors.border} thumbTintColor={colors.accent}
                  value={userRating} onValueChange={value => setUserRating(Math.round(value * 10) / 10)} />
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Increase rating by 0.1"
                  disabled={userRating >= 10} style={{ padding: 10 }} onPress={() => setUserRating((Math.round(userRating * 10) + 1) / 10)}>
                  <Ionicons name="add" size={22} color={userRating < 10 ? colors.text : colors.border} />
                </TouchableOpacity>
              </View>
              {userRating > 0 && <TouchableOpacity accessibilityRole="button" onPress={() => setUserRating(0)}>
                <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary, alignSelf: 'flex-end' }}>Clear rating</Text>
              </TouchableOpacity>}
            </View>

            <TextInput
              style={[styles.nameInput, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : colors.surface, borderColor: colors.border, color: colors.text }]}
              placeholder="Your name or handle"
              placeholderTextColor={colors.textSecondary}
              value={userNameInput}
              onChangeText={setUserNameInput}
            />

            <TextInput
              style={[styles.commentInput, { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : colors.surface, borderColor: colors.border, color: colors.text }]}
              placeholder={type === "artist" ? "How has their sound changed?" : type === "album" ? "Which songs stood out?" : "Which moment stayed with you?"}
              placeholderTextColor={colors.textSecondary}
              multiline
              numberOfLines={4}
              value={userCommentInput}
              onChangeText={setUserCommentInput}
            />

            <TouchableOpacity style={[styles.submitReviewBtn, { backgroundColor: colors.accent }]} disabled={saving} onPress={handleSubmitReview}>
              <Text style={styles.submitReviewBtnText}>{saving ? "Saving…" : "Save to journal"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
    marginTop: 10,
    marginBottom: 40,
  },
  card: {
    backgroundColor: 'rgba(13, 18, 31, 0.75)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    flexWrap: 'wrap',
    gap: 8,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 11,
    fontFamily: FONTS.displayBold,
    color: '#8992A5',
    letterSpacing: 1,
  },
  tagCountHeader: {
    fontSize: 10,
    fontFamily: FONTS.bodyMedium,
    color: '#8992A5',
  },
  tagChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(232, 168, 124, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(232, 168, 124, 0.3)',
  },
  tagChipText: {
    fontSize: 11,
    fontFamily: FONTS.bodySemiBold,
    color: '#D4A373',
  },
  tagChipCount: {
    fontSize: 9,
    fontFamily: FONTS.bodyBold,
    color: '#8992A5',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  loreTitle: {
    fontSize: 16,
    fontFamily: FONTS.displayBold,
    color: '#F4F7FF',
    marginBottom: 8,
  },
  loreBody: {
    fontSize: 13,
    fontFamily: FONTS.body,
    color: '#8992A5',
    lineHeight: 20,
  },
  loreBodyClamped: {
    opacity: 0.9,
  },
  expandBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  expandBtnText: {
    fontSize: 11,
    fontFamily: FONTS.displayBold,
    color: '#D4A373',
  },
  writeReviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#D4A373',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  writeReviewBtnText: {
    fontSize: 10,
    fontFamily: FONTS.displayBold,
    color: '#FFF',
    letterSpacing: 0.6,
  },
  reviewsList: {
    gap: 10,
  },
  reviewItem: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(16, 20, 31, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  reviewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  reviewAuthorGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewAuthor: {
    fontSize: 12,
    fontFamily: FONTS.bodyBold,
    color: '#F4F7FF',
  },
  curatorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(232, 168, 124, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  curatorBadgeText: {
    fontSize: 9,
    fontFamily: FONTS.bodySemiBold,
    color: '#D4A373',
  },
  reviewMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  reviewDate: {
    fontSize: 10,
    fontFamily: FONTS.body,
    color: 'rgba(137, 146, 165, 0.7)',
    marginLeft: 4,
  },
  reviewText: {
    fontSize: 12,
    fontFamily: FONTS.body,
    color: 'rgba(244, 247, 255, 0.85)',
    lineHeight: 18,
    fontStyle: 'italic',
  },
  reviewModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  reviewModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#10141F',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: FONTS.displayBold,
    color: '#F4F7FF',
  },
  modalItemTitle: {
    fontSize: 12,
    fontFamily: FONTS.body,
    color: '#8992A5',
    marginBottom: 14,
  },
  ratingPicker: {
    marginBottom: 16,
  },
  nameInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#FFF',
    fontSize: 13,
    fontFamily: FONTS.body,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  commentInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#FFF',
    fontSize: 13,
    fontFamily: FONTS.body,
    height: 90,
    textAlignVertical: 'top',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  submitReviewBtn: {
    backgroundColor: '#D4A373',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  submitReviewBtnText: {
    fontSize: 13,
    fontFamily: FONTS.displayBold,
    color: '#FFF',
  },
});
