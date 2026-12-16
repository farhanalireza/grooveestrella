// src/app/journal/page.jsx
"use client";

import { entitySubtitle } from "@/lib/places";
import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Plus, Mic2, Disc3, Music2 } from "lucide-react";
import LibraryCoverImage from "@/Components/LibraryCoverImage";
import { cloudScore, formatOf, formats, journalView, mergeJournal, scoreOf } from "@/lib/journalView";
import MusicDiaryEntries from "@/Components/MusicDiaryEntries";
import { toast } from "@/lib/toast";
import { useSupabaseAuth } from "@/contexts/SupabaseAuthContext";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { buildJournalEditorHref } from "@/lib/journalLinks";

export default function MusicJournalPage() {
  const router = useRouter();
  const { user, loading: authLoading, isConfigured } = useSupabaseAuth();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user && isConfigured) {
      router.push("/login?returnTo=%2Fjournal");
    }
  }, [user, authLoading, isConfigured, router]);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("all"); // 'all' | 'album' | 'track' | 'artist'
  const [filterMode, setFilterMode] = useState("all"); // 'all' | 'reviewed' | 'logs'
  const [selectedMood, setSelectedMood] = useState("all");
  const [sortBy, setSortBy] = useState("newest"); // 'newest' | 'highest' | 'oldest'

  const loadJournalEntries = async () => {
    let localLogs = [];
    try {
      const raw = localStorage.getItem("groove_journal_logs");
      if (raw) localLogs = JSON.parse(raw);
    } catch (_) {
      localLogs = [];
    }

    // If user is authenticated and Supabase is configured, fetch from cloud
    if (user && isSupabaseConfigured()) {
      try {
        const supabase = createClient();
        const { data: cloudJournals, error } = await supabase
          .from("journals")
          .select(`
            id,
            entry_text,
            mood,
            listened_date,
            is_public,
            created_at,
            user_ratings (
              score,
              rating_type
            ),
            music_entities (
              id,
              mbid,
              type,
              title,
              artist_credit, location:data->>location,
              cover_art_url
            )
          `)
          .eq("user_id", user.id)
          .order("listened_date", { ascending: false });

        if (!error && Array.isArray(cloudJournals) && cloudJournals.length > 0) {
          const formatted = cloudJournals.map((j) => ({
            id: j.id,
            targetId: j.music_entities?.mbid || j.music_entities?.id,
            targetType: j.music_entities?.type || "album",
            title: j.music_entities?.title || "Untitled",
            subtitle: entitySubtitle(j.music_entities),
            image: j.music_entities?.cover_art_url || "",
            ...cloudScore(j.user_ratings),
            date: j.listened_date,
            review: j.entry_text || "",
            mood: j.mood || "",
            is_public: j.is_public,
            createdAt: new Date(j.created_at).getTime(),
          }));

          setEntries(mergeJournal(formatted, localLogs));
          setLoading(false);
          return;
        }
      } catch (err) {
        console.warn("Could not sync cloud journals, showing local entries:", err.message);
      }
    }

    setEntries(localLogs);
    setLoading(false);
  };

  useEffect(() => {
    loadJournalEntries();

    const handleSync = () => loadJournalEntries();
    window.addEventListener("groove-journal-updated", handleSync);
    window.addEventListener("groove-rating-changed", handleSync);
    return () => {
      window.removeEventListener("groove-journal-updated", handleSync);
      window.removeEventListener("groove-rating-changed", handleSync);
    };
  }, [user]);

  const handleDeleteEntry = async (id) => {
    if (!confirm("Are you sure you want to remove this journal entry?")) return;

    const entry = entries.find(row => row.id === id);
    if (!entry) return;
    try {
      if (user && isSupabaseConfigured() && /^[a-f0-9-]{36}$/i.test(id)) {
        const { error } = await createClient().from("journals").delete().eq("id", id).eq("user_id", user.id);
        if (error) throw error;
      }
      const local = JSON.parse(localStorage.getItem("groove_journal_logs") || "[]");
      localStorage.setItem("groove_journal_logs", JSON.stringify(local.filter(row =>
        row.id !== id && !(entry.targetId && row.targetId === entry.targetId && formatOf(row) === formatOf(entry)))));
      setEntries(current => current.filter(row => row.id !== id));
    } catch {
      toast.error("Couldn’t remove this entry. Please try again.");
      return;
    }
    toast.success("Journal entry removed.");
  };

  // Distinct moods in logs
  const availableMoods = useMemo(() => {
    const set = new Set();
    entries.forEach((e) => {
      if (e.mood) set.add(e.mood);
    });
    return Array.from(set);
  }, [entries]);

  const filteredEntries = useMemo(() => journalView(entries, {
    query: searchQuery, type: selectedType, mode: filterMode, mood: selectedMood, sort: sortBy,
  }), [entries, searchQuery, selectedType, filterMode, selectedMood, sortBy]);

  const rated = entries.map(scoreOf).filter(Boolean);
  const average = rated.length ? (rated.reduce((a,b) => a+b, 0) / rated.length).toFixed(1) : null;
  const reviewed = entries.filter(entry => entry.review?.trim()).length;
  const filtered = searchQuery || selectedType !== "all" || filterMode !== "all" || selectedMood !== "all";
  const reset = () => {
    setSearchQuery(""); setSelectedType("all"); setFilterMode("all"); setSelectedMood("all");
  };

  return (
    <div className="min-h-screen text-[var(--theme-fg)] pt-7 px-4 sm:px-8 pb-36 max-w-4xl mx-auto space-y-7">
      <header>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight">Journal</h1>
          <Link href={buildJournalEditorHref({type: selectedType === 'all' ? 'album' : selectedType, returnTo:'/journal'})}
            className="flex items-center gap-1 px-4 py-3 text-sm rounded-full font-bold bg-[var(--theme-accent-bg)] text-[var(--theme-accent-fg)] transition active:scale-95">
            <Plus size={17}/>Log a listen
          </Link>
        </div>
        <p className="mt-2 text-sm text-[var(--theme-muted)]">{entries.length} logged · {reviewed} reviews{average && ` · ${average}/10 average`}</p>
      </header>
      <div role="group" aria-label="Music type" className="grid grid-cols-3 gap-2 sm:gap-4">
        {Object.entries(formats).map(([type, { label, color }]) => {
          const group = entries.filter(entry => formatOf(entry) === type);
          const cover = group.find(entry => entry.image);
          const Icon = { artist: Mic2, album: Disc3, track: Music2 }[type];
          return <button key={type} onClick={() => setSelectedType(selectedType === type ? "all" : type)}
            aria-pressed={selectedType === type} style={{ background: `linear-gradient(135deg,${color}42,${color}12)`, outlineColor: color }}
            className="relative overflow-hidden rounded-2xl p-3 sm:p-5 text-left cursor-pointer transition active:scale-95 aria-pressed:outline-2">
            <Icon size={20}/>
            {cover && <div className="absolute top-1 -right-3 size-14 sm:size-24 sm:right-4 sm:top-4 rotate-12 shadow-lg">
              <LibraryCoverImage src={cover.image} alt="" isCircle={type === "artist"}/>
            </div>}
            <strong className="block relative mt-7 sm:mt-5 text-2xl sm:text-3xl">{group.length}</strong>
            <span className="relative text-sm font-semibold">{label}s</span>
          </button>;
        })}
      </div>
      <div className="space-y-4">
        <label className="flex items-center gap-3 bg-[var(--theme-surface)] px-4 py-3 rounded-full">
          <Search size={18} className="text-[var(--theme-muted)]"/>
          <input type="search" aria-label="Search journal" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search music, reviews or moods" className="w-full min-w-0 outline-none bg-transparent"/>
        </label>
        <div className="flex gap-1 sm:gap-2 flex-wrap" role="group" aria-label="Entry type">
          {[["all","All"],["reviewed","Reviews"],["rated","Ratings"],["logs","No review"]].map(([value, label]) =>
            <button key={value} onClick={() => setFilterMode(value)} aria-pressed={filterMode === value}
              className="py-2.5 px-3 text-xs sm:text-sm font-bold rounded-full cursor-pointer aria-pressed:bg-[var(--theme-accent-bg)] aria-pressed:text-[var(--theme-accent-fg)]">{label}</button>)}
        </div>
        <div className="flex items-center gap-2 text-xs flex-wrap">
          <select aria-label="Filter mood" value={selectedMood} onChange={e => setSelectedMood(e.target.value)} className="max-w-36 p-2 rounded-xl bg-[var(--theme-surface)]">
            <option value="all">All moods</option>
            {availableMoods.map(mood => <option key={mood}>{mood}</option>)}
          </select>
          <select aria-label="Sort journal" value={sortBy} onChange={e => setSortBy(e.target.value)} className="p-2 rounded-xl bg-[var(--theme-surface)]">
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="highest">Highest rated</option>
          </select>
          {filtered && <button onClick={reset} className="text-[var(--theme-accent)] font-bold cursor-pointer ml-auto py-2">Clear filters</button>}
        </div>
      </div>
      {loading ? <p role="status">Loading journal…</p> : filteredEntries.length === 0 ? (
        <div className="text-center py-14 text-[var(--theme-muted)]">
          {filtered ? "No entries match these filters." : "Log an artist, album or song to start your journal."}
        </div>
      ) : (
        <MusicDiaryEntries sort={sortBy}
          entries={filteredEntries}
          isOwner={true}
          onEdit={(e) => {
            router.push(
              buildJournalEditorHref({
                mbid: e.targetId,
                type: formatOf(e),
                year: e.year,
                title: e.title,
                subtitle: e.subtitle,
                image: e.image,
                entryId: e.id,
                returnTo: "/journal",
              })
            );
          }}
          onDelete={handleDeleteEntry}
        />
      )}
    </div>
  );
}
