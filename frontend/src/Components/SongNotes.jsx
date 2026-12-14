"use client";

import { useEffect, useState } from "react";
import { Mic2, SlidersHorizontal, Sparkles } from "lucide-react";
import { loadLyrics, moods } from "@/lib/songDetails";
import useLocalText from "@/hooks/useLocalText";
import { toast } from "@/lib/toast";

function Lyrics({ song: { title, artist, album, duration } }) {
  const [text, setText] = useState("Finding lyrics…");
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let active = true;
    loadLyrics({ title, artist, album, duration }, controller.signal)
      .then(value => { if (active) setText(value); })
      .catch(() => { if (active) setText("Couldn’t reach LRCLIB. Reopen Lyrics to try again."); })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; controller.abort(); clearTimeout(timeout); };
  }, [title, artist, album, duration]);
  return <div className="py-6 max-w-xl mx-auto">
    <p className="whitespace-pre-line text-2xl sm:text-3xl font-bold leading-relaxed" aria-live="polite">{text}</p>
    <a className="inline-block text-sm mt-6 underline" href="https://lrclib.net" target="_blank" rel="noreferrer">Lyrics via LRCLIB</a>
  </div>;
}

export default function SongNotes({ id, song, credits, onCard }) {
  const [panel, setPanel] = useState("");
  const [mood, setMood] = useLocalText("groove_feeling_" + id);
  function choose(label) {
    try {
      setMood(mood === label ? "" : label);
    } catch { toast.error("Couldn’t save this feeling on this device."); }
  }
  return <section className="relative z-10 max-w-2xl mx-auto text-center mb-8">
    <div className="flex gap-2 justify-center flex-wrap">
      {[["Lyrics", Mic2], ["Credits", SlidersHorizontal], ["Share card", Sparkles]].map(([label, Icon]) =>
        <button key={label} aria-expanded={label === "Share card" ? undefined : panel === label}
          onClick={() => label === "Share card" ? onCard() : setPanel(panel === label ? "" : label)}
          className="flex items-center gap-1.5 bg-[var(--theme-surface)] aria-expanded:bg-[var(--theme-accent-bg)] aria-expanded:text-[var(--theme-accent-fg)] rounded-full px-3 py-3 text-xs font-bold cursor-pointer transition active:scale-95">
          <Icon size={15}/>{label}
        </button>)}
    </div>
    {panel === "Lyrics" && <Lyrics song={song}/>}
    {panel === "Credits" && <dl className="py-4 text-left divide-y divide-[var(--theme-border)]">
      {[{role:"Artist", names:song.artist}, ...credits].map(({role,names}) =>
        <div key={role} className="flex justify-between gap-4 py-3">
          <dt className="capitalize text-[var(--theme-muted)]">{role}</dt><dd className="font-bold text-right">{names}</dd>
        </div>)}
      {!credits.length && <div className="text-sm pt-3">No additional production credits listed.</div>}
    </dl>}
    <h2 className="text-xl font-bold tracking-tight mt-7 mb-3">What does this song feel like?</h2>
    <div className="flex flex-wrap gap-2 justify-center">
      {moods.map(([label,color]) => <button key={label} aria-pressed={label === mood}
        onClick={() => choose(label)} style={mood === label ? { background:color, color:"#211320" } : {}}
        className="flex items-center gap-2 text-xs font-semibold px-3 py-2.5 rounded-full bg-[var(--theme-surface)] transition cursor-pointer active:scale-95">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: mood === label ? "#211320" : color }}/>{label}
      </button>)}
    </div>
    {mood && <p className="mt-3 text-xs text-[var(--theme-muted)]">Saved on this device · Tap again to clear</p>}
  </section>;
}
