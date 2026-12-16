// src/Components/UserRatingWidget.jsx
"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Award, BookOpen, X } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useSupabaseAuth } from "@/contexts/SupabaseAuthContext";
import RatingAndJournalModal from "./RatingAndJournalModal";
import { toast } from "@/lib/toast";

import RatingSlider from "@/Components/RatingSlider";
import { communityScore, scoreOf } from "@/lib/journalView";
import { saveRating } from "@/lib/supabase/saveRating";

export default function UserRatingWidget({
  artistLabel = "Artist",
  id,
  type = "album", // track | album | artist
  musicbrainzRating = null,
  itemTitle = "Untitled",
  itemSubtitle = "",
  itemImage = "",
  itemYear = null,
  year = null,
  showMusicbrainz = true,
  className = "",
}) {
  const { user } = useSupabaseAuth();
  const [userRating, setUserRating] = useState(0);
  const [communitySummary, setCommunitySummary] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [showQuickRate, setShowQuickRate] = useState(false);
  const [draftRating, setDraftRating] = useState(null);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const quickRateRef = useRef(null);

  const storageKey = `groove_user_rating_${type}_${id}`;

  // Load initial user rating from localStorage
  const loadRating = useCallback(() => {
    if (!id || typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKey);
      setUserRating(raw ? scoreOf(JSON.parse(raw)) : 0);
    } catch (_) {
      setUserRating(0);
    }
    setIsLoaded(true);
  }, [id, storageKey]);

  useEffect(() => {
    loadRating();

    const handleRatingUpdate = (e) => {
      if (e.detail?.id === id && e.detail?.type === type) {
        setUserRating(scoreOf(e.detail));
      }
    };

    window.addEventListener("groove-rating-changed", handleRatingUpdate);
    return () => window.removeEventListener("groove-rating-changed", handleRatingUpdate);
  }, [id, type, loadRating]);

  // The native top layer keeps the slider above sticky detail-page tabs.
  useEffect(() => {
    if (showQuickRate) quickRateRef.current?.showModal();
  }, [showQuickRate]);

  // Query Supabase community rating summary (always public) & signed-in user's rating
  useEffect(() => {
    if (!id || !isSupabaseConfigured()) return;
    let active = true;
    const supabase = createClient();

    supabase
      .from("entity_ratings_summary")
      .select("*")
      .eq("mbid", id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active && !error && data && Number(data.total_ratings) > 0) {
          setCommunitySummary(data);
        }
      })
      .catch(() => {});

    if (user) {
      (async () => {
        try {
          const { data: ent } = await supabase
            .from("music_entities")
            .select("id")
            .eq("mbid", id)
            .maybeSingle();
          if (!active || !ent?.id) return;
          const { data: ur } = await supabase
            .from("user_ratings")
            .select("score, rating_type")
            .eq("user_id", user.id)
            .eq("entity_id", ent.id)
            .order("rating_type", { ascending: false }).limit(1)
            .maybeSingle();
          if (active && ur) {
            setUserRating(scoreOf(ur));
          }
        } catch (_) {}
      })();
    }

    return () => {
      active = false;
    };
  }, [id, user?.id]);

  // Quick-rate: saves rating and automatically logs to journal without review text or tags
  const handleQuickRate = async (score) => {
    const prevRating = userRating;
    setUserRating(score);
    setShowQuickRate(false);

    try {
      // 1. Save user rating to localStorage
      if (score) localStorage.setItem(storageKey, JSON.stringify({ score, updatedAt: Date.now() }));
      else localStorage.removeItem(storageKey);

      // Dispatch rating change event
      window.dispatchEvent(
        new CustomEvent("groove-rating-changed", {
          detail: { id, type, score },
        })
      );

      // 2. Automatically log to journal (without review text or tags)
      const rawJournal = localStorage.getItem("groove_journal_logs");
      let logs = rawJournal ? JSON.parse(rawJournal) : [];
      const existingIdx = logs.findIndex((l) => l.targetId === id && l.targetType === type);
      const entryDate = new Date().toISOString().split("T")[0];

      if (existingIdx >= 0) {
        logs[existingIdx].rating = score;
        delete logs[existingIdx].numericalScore;
        delete logs[existingIdx].ratingSystem;
        logs[existingIdx].updatedAt = Date.now();
      } else if (score) {
        const entryId = `journal_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        logs.unshift({
          id: entryId,
          targetId: id,
          targetType: type,
          title: itemTitle || "Untitled",
          subtitle: itemSubtitle || "",
          image: itemImage || "",
          rating: score,
          date: entryDate,
          review: "",
          mood: "",
          tags: [],
          is_public: true,
          updatedAt: Date.now(),
          createdAt: Date.now(),
        });
      }
      localStorage.setItem("groove_journal_logs", JSON.stringify(logs));

      // 3. Supabase Cloud Sync (if authenticated)
      if (user && isSupabaseConfigured()) {
        try {
          const supabase = createClient();
          let entityRecordId = null;
          const effectiveYear = Number.isInteger(itemYear) ? itemYear : Number.isInteger(year) ? year : null;

          try {
            const syncRes = await fetch("/api/entity/sync", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                mbid: id,
                type: type === "track" ? "track" : type === "artist" ? "artist" : "album",
                title: itemTitle || "Untitled",
                artist: itemSubtitle || "",
                year: effectiveYear,
                cover_art_url: itemImage || null,
              }),
            });
            if (syncRes.ok) {
              const syncData = await syncRes.json();
              if (syncData?.entity?.id) entityRecordId = syncData.entity.id;
            }
          } catch (_) {}

          if (!entityRecordId) {
            const { data: existingEntity } = await supabase
              .from("music_entities")
              .select("id")
              .eq("mbid", id)
              .maybeSingle();
            if (existingEntity) entityRecordId = existingEntity.id;
          }

          if (entityRecordId) {
            await saveRating(supabase, user.id, entityRecordId, score, entryDate);
          }
        } catch (error) {
          console.warn("Rating sync failed:", error.message);
          toast.warning("Saved on this device. Could not sync your rating.");
          window.dispatchEvent(new CustomEvent("groove-journal-updated", { detail: { targetId: id } }));
          return;
        }
      }

      window.dispatchEvent(
        new CustomEvent("groove-journal-updated", { detail: { targetId: id } })
      );

      toast.success(score ? `Rated ${score}/10 and logged to journal` : "Rating cleared");
    } catch (err) {
      setUserRating(prevRating);
      toast.error("Failed to save rating");
    }
  };

  const rawMb =
    musicbrainzRating?.value !== undefined
      ? Number(musicbrainzRating.value)
      : typeof musicbrainzRating === "number"
      ? musicbrainzRating
      : null;

  const mbVotes = musicbrainzRating?.votesCount || musicbrainzRating?.votes_count || null;

  const mbScore10 =
    rawMb !== null && rawMb > 0
      ? rawMb <= 5
        ? (rawMb * 2).toFixed(1)
        : rawMb.toFixed(1)
      : null;

  const communityDisplay10 = communityScore(communitySummary);

  const isArtist = type === "artist";
  const scoreLabel = `${userRating}/10`;

  if (!isLoaded) {
    return null;
  }

  return (
    <>
      <div className={`relative inline-flex items-center gap-2 select-none flex-wrap ${className}`}>
        {/* Primary Action for Albums, Tracks & Artists: "Log a Listen" / "Rate Artist" */}
        <button
          type="button"
          onClick={() => { setDraftRating(null); setShowQuickRate(false); setIsLogModalOpen(true); }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black text-zinc-950 bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 hover:opacity-95 active:scale-95 shadow-md shadow-amber-400/20 transition-all duration-200 cursor-pointer group shrink-0"
          title={isArtist ? `Rate and review this ${artistLabel.toLowerCase()}` : "Log a listen with rating, date, review & mood"}
        >
          <BookOpen size={13} className="text-zinc-950 shrink-0" />
          <span>{isArtist ? `Rate ${artistLabel}` : "Log a Listen"}</span>
        </button>

        <div className="inline-flex items-center gap-1.5 p-1 px-2 sm:px-2.5 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 shadow-md transition-all duration-200 hover:border-amber-400/35 shrink-0">
          {/* Rate Button */}
          <button
            type="button"
            onClick={() => { setDraftRating(userRating); setShowQuickRate(true); }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer active:scale-95 group ${
              userRating > 0
                ? "bg-amber-400/20 text-amber-300 border border-amber-400/40 shadow-[0_0_10px_rgba(251,191,36,0.2)] hover:border-amber-400/60"
                : "bg-amber-400/10 hover:bg-amber-400/20 text-amber-300 border border-amber-400/30 hover:border-amber-400/50"
            }`}
            title={
              userRating > 0
                ? `Your rating: ${scoreLabel}. Tap to change.`
                : "Tap to quickly rate"
            }
          >
            <span className="font-extrabold tracking-tight">
              {userRating > 0 ? scoreLabel : "Rate"}
            </span>
          </button>

          {/* Vertical Divider */}
          <div className="w-[1px] h-3.5 bg-white/20 mx-0.5" />

          {/* Community or MusicBrainz Score (Purple ribbon / Award icon) */}
          {communitySummary && Number(communitySummary.total_ratings) > 0 && communityDisplay10 ? (
            <div
              className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 pr-1 cursor-help"
              title={`GrooveEstrella Community: ${communityDisplay10}/10 (${communitySummary.total_ratings} ${
                Number(communitySummary.total_ratings) === 1 ? "rating" : "ratings"
              })`}
            >
              <Award size={13} className="shrink-0 text-amber-400" />
              <span>{communityDisplay10}/10</span>
              <span className="text-[9px] text-[var(--theme-muted)] font-normal">
                ({communitySummary.total_ratings})
              </span>
            </div>
          ) : showMusicbrainz && mbScore10 !== null && Number(mbScore10) > 0 ? (
            <div
              className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-300 pr-1 cursor-help"
              title={`MusicBrainz Community Rating: ${mbScore10}/10${mbVotes ? ` (${mbVotes} votes)` : ""}`}
            >
              <Award size={13} className="shrink-0 text-purple-400" />
              <span>{mbScore10}/10</span>
              {mbVotes && (
                <span className="text-[9px] text-[var(--theme-muted)] font-normal">
                  ({mbVotes})
                </span>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-300/70 pr-1">
              <Award size={13} className="shrink-0 text-purple-400/70" />
              <span className="text-[10px] text-[var(--theme-muted)]">Unrated</span>
            </div>
          )}
        </div>

        {showQuickRate && (
          <dialog ref={quickRateRef} aria-label="Quick rating"
            onCancel={() => setShowQuickRate(false)}
            onClick={event => { if (event.target === event.currentTarget) setShowQuickRate(false); }}
            className="fixed inset-0 m-auto w-[min(22rem,calc(100vw-2rem))] rounded-3xl bg-[var(--theme-bg)] p-0 shadow-2xl backdrop:bg-black/60">
            <div className="p-5 rounded-3xl bg-[var(--theme-card)] border border-[var(--theme-border)] space-y-3 text-left">
              <div className="flex items-center justify-between gap-3 text-[var(--theme-fg)]">
                <span className="truncate font-bold">{itemTitle}</span>
                <button type="button" aria-label="Close quick rating" onClick={() => setShowQuickRate(false)}
                  className="shrink-0 cursor-pointer rounded-full bg-[var(--theme-surface)] p-2">
                  <X size={16} />
                </button>
              </div>
              <RatingSlider value={draftRating} onChange={setDraftRating}
                onClear={() => setDraftRating(0)} />
              <button type="button" disabled={!draftRating && !userRating}
                onClick={() => handleQuickRate(draftRating)}
                className="w-full rounded-full bg-amber-400 text-zinc-950 font-bold text-xs py-2.5 disabled:opacity-40 cursor-pointer">
                {draftRating || !userRating ? "Save rating" : "Remove rating"}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickRate(false);
                    setIsLogModalOpen(true);
                  }}
                  className="text-xs font-bold text-[var(--theme-fg)] hover:underline inline-flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen size={14} />
                  <span>Write review & notes →</span>
                </button>
              </div>
            </div>
          </dialog>
        )}
      </div>

      {/* Full Music Journal & Rating Modal (Image 5) */}
      <RatingAndJournalModal
        isOpen={isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        id={id}
        type={type}
        title={itemTitle}
        subtitle={itemSubtitle}
        image={itemImage}
        year={itemYear || year}
        initialRating={userRating}
        draftRating={draftRating}
      />
    </>
  );
}
