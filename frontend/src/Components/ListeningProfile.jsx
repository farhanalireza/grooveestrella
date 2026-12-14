"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowUpRight, Share2, Star } from "lucide-react";
import { toast } from "@/lib/toast";
import { art, monthlyLogs, topTags, topCredits } from "@/lib/listening";
import LibraryCoverImage from "./LibraryCoverImage";

const ink = ["#ffc18d", "#ea818c", "#b99aff", "#85ddc7"];

export function ProfileCover({ name, items }) {
  const covers = [...new Set(items.map(art).filter(Boolean))].slice(0, 5);
  const hue = Array.from(name || "Groove").reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
  return (
    <div aria-hidden="true" className="relative isolate flex h-32 sm:h-48 overflow-hidden rounded-3xl -mb-9"
      style={{ background: `linear-gradient(115deg,hsl(${hue} 55% 25%),hsl(${hue + 50} 65% 56%),#e8a87c)` }}>
      {covers.map(src => <LibraryCoverImage key={src} src={src} alt="" priority className="flex-1 min-w-0 h-full !rounded-none" />)}
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent" />
      <div className="absolute inset-0 flex items-center gap-0.5 sm:gap-1 px-2 opacity-30">
        {Array.from({ length: 92 }, (_, i) => <i key={i} className="flex-1 rounded-full bg-white" style={{ height: Math.round(5 + Math.abs(Math.sin(i * 7 + hue) * Math.cos(i / 9)) * 70) + "%" }} />)}
      </div>
    </div>
  );
}

export function ListeningMonths({ entries }) {
  const [key, setKey] = useState("");
  const months = monthlyLogs(entries);
  const current = months.find(m => m.key === key) || months[0];
  if (!current) return null;
  return (
    <section className="rounded-3xl bg-[var(--theme-surface)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-xl font-bold">Listening journal</h2>
        <select aria-label="Listening month" value={current.key} onChange={event => setKey(event.target.value)}
          className="text-sm rounded-full px-3 py-2 bg-[var(--theme-bg)]">
          {months.map(m => <option key={m.key} value={m.key}>
            {new Date(m.key + "-01").toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })}
          </option>)}
        </select>
      </div>
      <div className="flex gap-6 flex-wrap">
        {[[current.entries.length, "Entries"], [current.days.size, "Days logged"], [current.artists.size, "Artist credits"]].map(([value, label]) =>
          <div key={label}><strong className="block text-3xl">{value}</strong><span className="text-xs text-[var(--theme-muted)]">{label}</span></div>)}
      </div>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: new Date(Date.UTC(+current.key.slice(0,4), +current.key.slice(5), 0)).getUTCDate() }, (_, i) =>
          <i key={i} className="flex-1 h-6 rounded-sm" style={{ background: current.days.has(current.key + "-" + String(i + 1).padStart(2, "0")) ? "var(--theme-accent)" : "var(--theme-border)" }} />)}
      </div>
    </section>
  );
}

function Showcase({ kind, items, pins, onPin }) {
  const rank = new Map(pins.map((id, i) => [id, i]));
  const ordered = [...items].sort((a,b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
  return (
    <section className="min-w-0">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xl font-bold">Favorite {kind}s</h2>
        <Link className="text-sm text-[var(--theme-accent)]" href={`/library?tab=${kind}s`}>All {items.length} <ArrowUpRight className="inline" size={15}/></Link>
      </div>
      {items.length ? <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
        {ordered.map(item => {
          const title = item.title || item.name;
          const pinned = pins.includes(item.id);
          return <div key={item.id} className="relative shrink-0 w-28 sm:w-36 snap-start">
            <Link href={`/${kind}/${item.id}`}>
              <div className="aspect-square">
                <LibraryCoverImage src={art(item)} alt="" isCircle={kind === "artist"} />
              </div>
              <span className="block text-sm font-semibold truncate mt-2">{title}</span>
            </Link>
            <button className="absolute top-1 right-1 rounded-full bg-black/75 text-white p-2 cursor-pointer" aria-label={`Feature ${title}`} aria-pressed={pinned} onClick={() => onPin(item.id)}>
              <Star size={16} fill={pinned ? "#ffc18d" : "none"} />
            </button>
          </div>;
        })}
      </div> : <Link href={`/search?type=${kind}`} className="block rounded-2xl p-5 text-sm bg-[var(--theme-surface)]">Discover {kind}s to save <ArrowUpRight className="inline" size={15}/></Link>}
    </section>
  );
}

export function MusicDNA({ name, genres, collections, entries, pins, onPin }) {
  const card = useRef(null);
  const [busy, setBusy] = useState(false);
  const counts = Object.values(collections).map(list => list.length);
  const total = counts.reduce((n, c) => n + c, 0);
  const credits = topCredits([...collections.songs, ...collections.albums]);
  const tags = topTags([...collections.songs, ...collections.albums, ...collections.artists]);
  async function share() {
    setBusy(true);
    try {
      const { toBlob } = await import("html-to-image");
      const blob = await toBlob(card.current, { pixelRatio: 3, skipFonts: true });
      if (!blob) throw new Error("No image");
      const file = new File([blob], "music-dna.png", { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "My Music DNA" });
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
    } catch (error) {
      if (error.name !== "AbortError") toast.error("Couldn’t share this card. Please try again.");
    } finally { setBusy(false); }
  }
  return (
    <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-7 items-start">
      <div className="min-w-0 space-y-4">
        <div ref={card} className="relative isolate overflow-hidden rounded-3xl p-6 space-y-5" style={{ background: "radial-gradient(ellipse at 100% 0%,#9d4748,transparent 65%),linear-gradient(140deg,#48112d,#1b0b24)",color:"#fff2df" }}>
          <div className="flex items-center justify-between text-xs tracking-widest uppercase font-bold"><span>GrooveEstrella</span><span>✦</span></div>
          <div><h2 className="text-4xl font-bold tracking-tight">Music DNA</h2><p className="truncate">{name}</p></div>
          <div className="flex h-20 gap-1 items-center" aria-hidden="true">
            {Array.from({length: 48}, (_, i) => <i key={i} className="rounded-full flex-1" style={{ background: ink[i % 4], height: Math.round(12 + Math.abs(Math.sin(i * 13 + counts[i % 4])) * 85) + "%" }} />)}
          </div>
          <p className="font-semibold text-lg capitalize break-words">{genres.slice(0,4).join(" · ") || tags.map(([tag]) => tag).join(" · ") || credits.slice(0,2).map(([artist]) => artist).join(" · ") || "My collection"}</p>
          <div className="flex h-2 rounded-full overflow-hidden bg-white/10">
            {counts.map((count,i) => <span key={i} style={{ background: ink[i], width: 100 * count / (total || 1) + "%" }} />)}
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm capitalize">
            {Object.keys(collections).map((label,i) => <span key={label}><b style={{color:ink[i]}}>● </b>{counts[i]} {counts[i] === 1 ? label.slice(0,-1) : label}</span>)}
          </div>
        </div>
        <button onClick={share} disabled={busy} className="rounded-full w-full flex gap-2 items-center justify-center font-bold text-sm py-3 cursor-pointer bg-[var(--theme-accent-bg)] text-[var(--theme-accent-fg)]"><Share2 size={16}/>{busy ? "Preparing…" : "Share Music DNA"}</button>
        {[["Most collected artists", credits], ["Top tags in saved music", tags]].map(([title, rows]) =>
          rows.length > 0 && <section key={title} className="space-y-2">
            <h3 className="font-bold">{title}</h3>
            {rows === credits && <p className="text-xs text-[var(--theme-muted)]">By saved songs and albums</p>}
            {rows.map(([label, n]) => <div key={label} className="flex gap-3 items-center text-sm">
              <span className="w-28 truncate capitalize" title={label}>{label}</span>
              <span className="flex-1"><i className="block rounded-full h-2 bg-[var(--theme-accent)]" style={{width: n / rows[0][1] * 100 + "%"}} /></span>{n}
            </div>)}
          </section>)}
      </div>
      <div className="min-w-0 space-y-6">
        <Link href="/library" className="flex items-center justify-between text-sm font-bold text-[var(--theme-accent)]">Open library · {total} saved <ArrowUpRight size={18}/></Link>
        <p className="text-sm text-[var(--theme-muted)]">Star a saved artist or album to move it to the front and feature it on your personal cover.</p>
        {["artist","album"].map(kind => <Showcase key={kind} kind={kind} items={collections[kind+"s"]} pins={pins} onPin={onPin}/>)}
        <ListeningMonths entries={entries}/>
      </div>
    </div>
  );
}
