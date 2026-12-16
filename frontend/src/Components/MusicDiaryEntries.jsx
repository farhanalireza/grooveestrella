"use client";

import CountryFlag from "@/Components/CountryFlag";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Edit3, Lock, Trash2 } from "lucide-react";
import LibraryCoverImage from "./LibraryCoverImage";
import JournalTag from "./JournalTag";
import { entryDay, formatOf, journalView, scoreOf } from "@/lib/journalView";

const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

function Entry({ entry, isOwner, onEdit, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const type = formatOf(entry);
  const date = entryDay(entry);
  const score = scoreOf(entry);
  const review = entry.review?.trim();
  const href = type !== "unknown" && entry.targetId ? `/${type}/${encodeURIComponent(entry.targetId)}` : null;
  const Title = href ? Link : "div";
  return <article className="py-5 flex gap-3 sm:gap-5">
    <Title href={href || undefined} className="shrink-0" aria-label={entry.title}>
      <div className="size-16 sm:size-24">
        <LibraryCoverImage src={entry.image} alt="" isCircle={type === "artist"} />
      </div>
    </Title>
    <div className="min-w-0 flex-1 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <JournalTag type={type} />
        {date && <time dateTime={date} className="text-xs text-[var(--theme-muted)]">{new Date(date).toLocaleDateString('en', { month:'short', day:'numeric', timeZone:'UTC' })}</time>}
        {isOwner && (entry.is_public ?? entry.isPublic) === false && <Lock size={13} aria-label="Private"/>}
        {!!score && <span className="ml-auto inline-flex items-center gap-1 font-bold text-sm tabular-nums">
          {score}/10
        </span>}
      </div>
      <Title href={href || undefined} className="block break-words">
        <h3 className="font-bold text-lg sm:text-xl tracking-tight leading-tight">{entry.title}</h3>
        <p className="text-sm text-[var(--theme-muted)]">{type === "artist" && entry.subtitle && entry.subtitle !== entry.title
          ? <><CountryFlag country={entry.subtitle} />{entry.year && ` · ${entry.year}`}</>
          : [entry.subtitle !== entry.title && entry.subtitle, entry.year].filter(Boolean).join(" · ")}</p>
      </Title>
      {review && <p className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        {expanded || review.length <= 200 ? review : review.slice(0,200) + "…"}
        {review.length > 200 && <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className="ml-2 text-sm font-bold text-[var(--theme-accent)] cursor-pointer">{expanded ? "Less" : "Read more"}</button>}
      </p>}
      <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--theme-muted)]">
        <span>{review ? "Review" : score ? "Rating" : "Listen"}</span>
        {entry.mood && <span className="rounded-full px-2.5 py-1 bg-[var(--theme-surface)]">{entry.mood}</span>}
        {isOwner && <div className="flex ml-auto">
          {onEdit && <button className="p-2.5 cursor-pointer hover:text-[var(--theme-accent)]" aria-label={`Edit ${entry.title}`} onClick={() => onEdit(entry)}><Edit3 size={16}/></button>}
          {onDelete && <button className="p-2.5 cursor-pointer hover:text-rose-400" aria-label={`Remove ${entry.title}`} onClick={() => onDelete(entry.id)}><Trash2 size={16}/></button>}
        </div>}
      </div>
    </div>
  </article>;
}

export default function MusicDiaryEntries({ entries = [], sort, isOwner = true, onEdit, onDelete, onOpenNew }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const entry of sort ? entries : journalView(entries, {})) {
      const day = entryDay(entry);
      const label = sort === "highest" ? "Highest rated" : day ? monthLabel.format(new Date(day)) : "Undated";
      if (!map.has(label)) map.set(label, { rows: [], days: new Set() });
      const group = map.get(label);
      group.rows.push(entry);
      if (day) group.days.add(day);
    }
    return [...map];
  }, [entries, sort]);

  if (!groups.length) return <div className="text-center py-8">No entries yet.
    {isOwner && onOpenNew && <button className="ml-2 underline" onClick={onOpenNew}>Log a listen</button>}
  </div>;
  return <div className="space-y-8">
    {groups.map(([label, { rows, days }]) => <section key={label}>
      <header className="flex items-baseline justify-between gap-2 flex-wrap">
        <h2 className="text-2xl tracking-tight font-bold">{label}</h2>
        <span className="text-xs text-[var(--theme-muted)]">{rows.length} {rows.length === 1 ? "entry" : "entries"} · {days.size} {days.size === 1 ? "day" : "days"}</span>
      </header>
      <div className="divide-y divide-[var(--theme-border)]">
        {rows.map(entry => <Entry key={entry.id} {...{ entry, isOwner, onEdit, onDelete }}/>)}
      </div>
    </section>)}
  </div>;
}
