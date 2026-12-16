// src/Components/RatingAndJournalModal.jsx
"use client";

import CountryFlag from "@/Components/CountryFlag";
import JournalTag from "./JournalTag";
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  X,
  BookOpen,
  Calendar,
  Sparkles,
  Check,
  Trash2,
  Lock,
  Globe,
  Smile,
  Disc,
  User,
  Music,
} from "lucide-react";
import { toast } from "@/lib/toast";
import { useSupabaseAuth } from "@/contexts/SupabaseAuthContext";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

import RatingSlider from "@/Components/RatingSlider";
import { scoreOf } from "@/lib/journalView";
import { saveRating } from "@/lib/supabase/saveRating";

const SUGGESTED_MOODS = [
  "Late night headphones",
  "First full listen",
  "Vinyl session",
  "Rainy evening",
  "Deep focus",
  "Morning coffee",
  "Live memories",
];

export default function RatingAndJournalModal({
  isOpen,
  onClose,
  id,
  type = "album", // 'album' | 'track' | 'artist'
  title = "Untitled",
  subtitle = "",
  image = "",
  year = null,
  itemYear = null,
  initialRating = 0,
  draftRating = null,
  initialReview = "",
  journalEntryId = null,
}) {
  const { user } = useSupabaseAuth();
  const [mounted, setMounted] = useState(false);

  const [rating, setRating] = useState(initialRating);

  const [reflection, setReflection] = useState(initialReview || "");
  const [moodContext, setMoodContext] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [entryDate, setEntryDate] = useState(() => {
    return new Date().toISOString().split("T")[0];
  });
  const [existingJournalEntry, setExistingJournalEntry] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const ratingStorageKey = `groove_user_rating_${type}_${id}`;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Sync state on modal open
  useEffect(() => {
    if (!isOpen || typeof window === "undefined" || !id) return;

    try {
      // 1. Load user rating from localStorage
      const rawRating = localStorage.getItem(ratingStorageKey);
      const currentScore = rawRating ? scoreOf(JSON.parse(rawRating)) : initialRating;
      setRating(draftRating ?? currentScore);

      // 2. Load existing journal entry if any
      const rawJournal = localStorage.getItem("groove_journal_logs");
      if (rawJournal) {
        const logs = JSON.parse(rawJournal);
        const match = journalEntryId
          ? logs.find((l) => l.id === journalEntryId)
          : logs.find((l) => l.targetId === id && l.targetType === type);

        if (match) {
          setExistingJournalEntry(match);
          setReflection(match.review || match.reflection || match.entry_text || "");
          setMoodContext(match.mood || "");
          setIsPublic(match.is_public !== undefined ? match.is_public : true);
          if (match.date || match.listened_date) {
            const rawDate = match.date || match.listened_date;
            setEntryDate(rawDate.split("T")[0]);
          }
          if (draftRating == null && !currentScore) setRating(scoreOf(match));
        } else {
          setExistingJournalEntry(null);
          setReflection(initialReview || "");
          setMoodContext("");
          setIsPublic(true);
        }
      }

      // 3. Supabase Cloud Sync check
      if (user && isSupabaseConfigured()) {
        const supabase = createClient();
        (async () => {
          try {
            const { data: entityData } = await supabase
              .from("music_entities")
              .select("id")
              .eq("mbid", id)
              .maybeSingle();

            if (entityData?.id) {
              const { data: cloudEntry } = await supabase
                .from("journals")
                .select(`
                  id,
                  entry_text,
                  mood,
                  listened_date,
                  is_public,
                  user_ratings ( score, rating_type )
                `)
                .eq("user_id", user.id)
                .eq("entity_id", entityData.id)
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();

              if (cloudEntry) {
                setExistingJournalEntry((prev) => ({
                  ...(prev || {}),
                  id: cloudEntry.id,
                  entry_text: cloudEntry.entry_text,
                  mood: cloudEntry.mood,
                  listened_date: cloudEntry.listened_date,
                  is_public: cloudEntry.is_public,
                }));
                if (cloudEntry.entry_text) setReflection(cloudEntry.entry_text);
                if (cloudEntry.mood) setMoodContext(cloudEntry.mood);
                if (cloudEntry.listened_date) setEntryDate(cloudEntry.listened_date.split("T")[0]);
                if (cloudEntry.is_public !== undefined) setIsPublic(cloudEntry.is_public);
                if (draftRating == null && cloudEntry.user_ratings) setRating(scoreOf(cloudEntry.user_ratings));
              }
            }
          } catch (_) {}
        })();
      }
    } catch (_) {}
  }, [isOpen, id, type, journalEntryId, ratingStorageKey, initialRating, draftRating, initialReview, user]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleSave = async () => {
    if (rating === 0 && !reflection.trim()) {
      toast.warning("Please choose a rating or write a review note.");
      return;
    }

    setIsSaving(true);
    try {
      // 1. Save user rating to localStorage
      if (rating > 0) {
        localStorage.setItem(
          ratingStorageKey,
          JSON.stringify({
            score: rating,
            updatedAt: Date.now(),
          })
        );
      } else {
        localStorage.removeItem(ratingStorageKey);
      }

      window.dispatchEvent(
        new CustomEvent("groove-rating-changed", {
          detail: { id, type, score: rating },
        })
      );

      // 2. Save or update journal entry in localStorage
      const rawJournal = localStorage.getItem("groove_journal_logs");
      let logs = rawJournal ? JSON.parse(rawJournal) : [];

      const entryId =
        existingJournalEntry?.id ||
        journalEntryId ||
        `journal_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

      const newEntry = {
        id: entryId,
        targetId: id,
        targetType: type,
        title: title || "Untitled",
        subtitle: subtitle || "",
        image: image || "",
        rating,
        date: entryDate,
        review: reflection.trim(),
        mood: moodContext.trim(),
        tags: [],
        is_public: isPublic,
        updatedAt: Date.now(),
        createdAt: existingJournalEntry?.createdAt || Date.now(),
      };

      logs = logs.filter(
        (l) => l.id !== entryId && !(l.targetId === id && l.targetType === type)
      );
      logs.unshift(newEntry);
      localStorage.setItem("groove_journal_logs", JSON.stringify(logs));

      // 3. Supabase Cloud Sync
      if (user && isSupabaseConfigured()) {
        try {
          const supabase = createClient();
          let entityRecordId = null;
          const effectiveYear = Number.isInteger(year) ? year : Number.isInteger(itemYear) ? itemYear : null;

          try {
            const syncRes = await fetch("/api/entity/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                mbid: id,
                type: type === "track" ? "track" : type === "artist" ? "artist" : "album",
                title: title || "Untitled",
                artist: subtitle || "",
                year: effectiveYear,
                cover_art_url: image || null,
              }),
            });
            if (syncRes.ok) {
              const syncData = await syncRes.json();
              if (syncData?.entity?.id) {
                entityRecordId = syncData.entity.id;
              }
            }
          } catch (_) {}

          if (!entityRecordId) {
            const { data: existingEntity } = await supabase
              .from("music_entities")
              .select("id, year")
              .eq("mbid", id)
              .maybeSingle();

            if (existingEntity) {
              entityRecordId = existingEntity.id;
            } else {
              const { data: insertedEntity } = await supabase
                .from("music_entities")
                .insert({
                  mbid: id,
                  type: type === "track" ? "track" : type === "artist" ? "artist" : "album",
                  title: title || "Untitled",
                  artist_credit: subtitle || "",
                  year: effectiveYear,
                  cover_art_url: image || null,
                  data: { groovelink: {} },
                })
                .select("id")
                .single();
              if (insertedEntity) entityRecordId = insertedEntity.id;
            }
          }

          if (entityRecordId) {
            const ratingRecordId = await saveRating(supabase, user.id, entityRecordId, rating, entryDate,
              isPublic ? reflection.trim() || null : null);

            const { data: existingJournals } = await supabase
              .from("journals")
              .select("id")
              .eq("user_id", user.id)
              .eq("entity_id", entityRecordId)
              .order("created_at", { ascending: false });

            let targetJournalId = null;
            if (existingJournalEntry?.id && typeof existingJournalEntry.id === "string") {
              targetJournalId = existingJournalEntry.id;
            } else if (existingJournals && existingJournals.length > 0) {
              targetJournalId = existingJournals[0].id;
            }

            if (targetJournalId) {
              await supabase
                .from("journals")
                .update({
                  entry_text: reflection.trim() || null,
                  mood: moodContext.trim() || null,
                  listened_date: entryDate,
                  rating_id: ratingRecordId,
                  is_public: isPublic,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", targetJournalId);
            } else {
              await supabase.from("journals").insert({
                user_id: user.id,
                entity_id: entityRecordId,
                entry_text: reflection.trim() || null,
                mood: moodContext.trim() || null,
                listened_date: entryDate,
                rating_id: ratingRecordId,
                is_public: isPublic,
              });
            }
          }
        } catch (cloudErr) {
          console.warn("Could not sync to Supabase:", cloudErr?.message);
        }
      }

      window.dispatchEvent(
        new CustomEvent("groove-journal-updated", {
          detail: { targetId: id, entryId },
        })
      );

      toast.success("Saved to your Music Journal");
      onClose();
    } catch (err) {
      console.error("Failed to save journal log:", err);
      toast.error("Failed to save journal log. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEntry = async () => {
    if (!existingJournalEntry) return;
    try {
      const rawJournal = localStorage.getItem("groove_journal_logs");
      if (rawJournal) {
        const logs = JSON.parse(rawJournal).filter((l) => l.id !== existingJournalEntry.id);
        localStorage.setItem("groove_journal_logs", JSON.stringify(logs));
      }

      if (user && isSupabaseConfigured() && existingJournalEntry.id) {
        try {
          const supabase = createClient();
          await supabase.from("journals").delete().eq("id", existingJournalEntry.id);
        } catch (_) {}
      }

      window.dispatchEvent(
        new CustomEvent("groove-journal-updated", {
          detail: { targetId: id },
        })
      );
      toast.info("Journal entry removed");
      onClose();
    } catch (_) {}
  };

  if (!isOpen || !mounted) return null;

  const TypeIcon = type === "artist" ? User : type === "track" ? Music : Disc;
  const effectiveYear = Number.isInteger(year) ? year : Number.isInteger(itemYear) ? itemYear : null;

  // Render via React Portal to document.body to ensure it floats above all navbars and cards!
  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-md animate-fade-in p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-xl max-h-[94vh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-3xl bg-[var(--theme-card)] border border-[var(--theme-border)] shadow-2xl text-[var(--theme-fg)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. STICKY TOP HEADER: Artwork + Entity Info + Page Title + Back Button */}
        <div className="sticky top-0 z-30 flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[var(--theme-border)]/50 bg-[var(--theme-card)]/95 backdrop-blur-xl shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-[var(--theme-surface)] active:scale-95 text-[var(--theme-muted)] hover:text-[var(--theme-fg)] transition cursor-pointer shrink-0"
              title="Close modal"
            >
              <ArrowLeft size={18} />
            </button>

            {image ? (
              <img
                src={image}
                alt={title}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-cover shrink-0 shadow-sm ring-1 ring-white/15"
                onError={(e) => {
                  e.currentTarget.src = "https://placehold.co/100x100/17020B/E8A87C?text=Groove";
                }}
              />
            ) : (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[var(--theme-surface)] flex items-center justify-center text-[var(--theme-muted)] shrink-0 border border-[var(--theme-border)]">
                <TypeIcon size={18} />
              </div>
            )}

            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold text-[var(--theme-fg)] truncate leading-tight">
                {title}
              </h3>
              <p className="text-[11px] text-[var(--theme-muted)] truncate">
                {type === "artist" && subtitle ? <CountryFlag country={subtitle} /> : subtitle || (type === "artist" ? "Artist" : type === "track" ? "Song" : "Album")}
                {effectiveYear ? ` · ${effectiveYear}` : ""}
              </p>
            </div>
          </div>

          <JournalTag type={type}/>
        </div>

        {/* 2. MAIN SCROLLABLE CONTENT (In Exact Priority Order) */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* SECTION A: YOUR RATING (Most Important Section) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--theme-surface)]/60 border border-[var(--theme-border)]/70 space-y-3.5 shadow-sm">
            <RatingSlider value={rating} onChange={setRating} onClear={() => setRating(0)} />
          </div>

          {/* SECTION B: LISTENED DATE */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--theme-surface)]/50 border border-[var(--theme-border)]/60 space-y-2">
            <label
              htmlFor="modal-listened-date"
              className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--theme-fg)]"
            >
              <Calendar size={13} className="text-amber-400" />
              <span>Listened Date</span>
            </label>
            <input
              id="modal-listened-date"
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full sm:w-auto min-w-[220px] rounded-xl bg-[var(--theme-card)] border border-[var(--theme-border)] px-4 py-2.5 text-xs sm:text-sm text-[var(--theme-fg)] font-sans cursor-pointer focus:outline-none focus:border-amber-400/60 transition"
            />
          </div>

          {/* SECTION C: REVIEW & THOUGHTS */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--theme-surface)]/50 border border-[var(--theme-border)]/60 space-y-2">
            <div className="space-y-0.5">
              <label
                htmlFor="modal-review-text"
                className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--theme-fg)]"
              >
                <BookOpen size={13} className="text-amber-400" />
                <span>Review &amp; Thoughts</span>
              </label>
              <p className="text-[11px] text-[var(--theme-muted)]">
                This will appear as your public review if you make the entry public.
              </p>
            </div>

            <textarea
              id="modal-review-text"
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="What stood out? Favorite tracks, production, lyrics, or how it made you feel..."
              rows={4}
              className="w-full rounded-xl bg-[var(--theme-card)] border border-[var(--theme-border)] p-3.5 text-xs sm:text-sm leading-relaxed text-[var(--theme-fg)] placeholder:text-[var(--theme-muted)]/50 focus:outline-none focus:border-amber-400/60 transition resize-none"
            />
          </div>

          {/* SECTION D: MOOD / CONTEXT (OPTIONAL) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--theme-surface)]/50 border border-[var(--theme-border)]/60 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--theme-fg)] flex items-center gap-1.5">
                <Smile size={13} className="text-amber-400" />
                <span>Mood / Context</span>
              </span>
              <span className="text-[10px] text-[var(--theme-muted)] font-medium">
                Optional · Free text
              </span>
            </div>

            <input
              type="text"
              value={moodContext}
              onChange={(e) => setMoodContext(e.target.value)}
              placeholder="e.g. Late night headphones, rainy Sunday spin..."
              maxLength={80}
              className="w-full rounded-xl bg-[var(--theme-card)] border border-[var(--theme-border)] px-4 py-2 text-xs sm:text-sm text-[var(--theme-fg)] placeholder:text-[var(--theme-muted)]/50 focus:outline-none focus:border-amber-400/60 transition"
            />

            <div className="flex flex-wrap gap-1.5 pt-1">
              {SUGGESTED_MOODS.map((suggestion) => {
                const isSelected = moodContext.trim().toLowerCase() === suggestion.toLowerCase();
                return (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setMoodContext(isSelected ? "" : suggestion)}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium transition cursor-pointer ${
                      isSelected
                        ? "bg-amber-400/20 border border-amber-400/40 text-amber-300 font-semibold"
                        : "bg-[var(--theme-card)] border border-[var(--theme-border)] text-[var(--theme-muted)] hover:text-[var(--theme-fg)]"
                    }`}
                  >
                    {suggestion}
                  </button>
                );
              })}
            </div>
          </div>

          {/* SECTION E: ENTRY VISIBILITY */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--theme-surface)]/50 border border-[var(--theme-border)]/60 space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--theme-fg)] block">
              Entry Visibility
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                  isPublic
                    ? "bg-emerald-500/10 border-emerald-500/40 text-[var(--theme-fg)]"
                    : "bg-[var(--theme-card)] border-[var(--theme-border)] text-[var(--theme-muted)] hover:text-[var(--theme-fg)]"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    isPublic ? "bg-emerald-500/20 text-emerald-400" : "bg-white/5 text-[var(--theme-muted)]"
                  }`}
                >
                  <Globe size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs sm:text-sm font-bold">Public Review</span>
                    {isPublic && <Check size={14} className="text-emerald-400" />}
                  </div>
                  <p className="text-[11px] text-[var(--theme-muted)] mt-0.5">
                    Visible on your public profile and the entity page.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                  !isPublic
                    ? "bg-amber-400/10 border-amber-400/40 text-[var(--theme-fg)]"
                    : "bg-[var(--theme-card)] border-[var(--theme-border)] text-[var(--theme-muted)] hover:text-[var(--theme-fg)]"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    !isPublic ? "bg-amber-400/20 text-amber-300" : "bg-white/5 text-[var(--theme-muted)]"
                  }`}
                >
                  <Lock size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs sm:text-sm font-bold">Private Log</span>
                    {!isPublic && <Check size={14} className="text-amber-300" />}
                  </div>
                  <p className="text-[11px] text-[var(--theme-muted)] mt-0.5">
                    Only you see your notes. Rating still stays public.
                  </p>
                </div>
              </button>
            </div>

            <p className="text-[11px] text-[var(--theme-muted)] pt-1">
              * <strong className="text-[var(--theme-fg)]">Your rating is always public</strong> and contributes to community averages.
            </p>
          </div>
        </div>

        {/* 3. STICKY BOTTOM ACTION BAR: Cancel & Save Listen */}
        <div className="sticky bottom-0 z-30 p-4 sm:p-5 border-t border-[var(--theme-border)]/50 bg-[var(--theme-card)]/95 backdrop-blur-xl flex items-center justify-between gap-3 shrink-0">
          <div>
            {existingJournalEntry && (
              <button
                type="button"
                onClick={handleDeleteEntry}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-400 hover:bg-rose-500/10 text-xs font-bold transition cursor-pointer"
                title="Delete this journal entry"
              >
                <Trash2 size={14} />
                <span className="hidden sm:inline">Delete Log</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-full border border-[var(--theme-border)] bg-[var(--theme-surface)] hover:bg-[var(--theme-card)] text-xs sm:text-sm font-bold text-[var(--theme-muted)] hover:text-[var(--theme-fg)] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-6 py-2 sm:px-7 sm:py-2.5 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 hover:opacity-95 text-zinc-950 text-xs sm:text-sm font-black transition-all duration-200 active:scale-95 shadow-lg shadow-amber-400/25 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles size={14} fill="currentColor" />
              <span>{isSaving ? "Saving..." : "Save Listen"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
