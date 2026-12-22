"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Disc3 } from "lucide-react";

export default function ListenOrder({ id }) {
  const [order, setOrder] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/artist/${encodeURIComponent(id)}?view=listen-order`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Artist unavailable");
        return response.json();
      })
      .then(setOrder)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <section className="mx-auto w-full max-w-2xl px-5 pt-7 pb-32 sm:px-8 sm:pt-12">
      <Link href={`/artist/${encodeURIComponent(id)}`} className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--theme-muted)] hover:text-[var(--theme-fg)]">
        <ArrowLeft size={17} aria-hidden="true" /> {order?.artistName || "Back to artist"}
      </Link>
      <h1 className="mt-6 text-4xl sm:text-5xl font-bold tracking-tight">Listen Order</h1>
      {!order && !failed && <p role="status" className="mt-5 text-[var(--theme-muted)]">Loading studio albums…</p>}
      {(failed || order?.incomplete) && (
        <p role="alert" className="mt-5 text-sm">
          {failed ? "Couldn’t load studio albums." : "Some studio albums couldn’t be loaded."}{" "}
          <button type="button" className="underline" onClick={() => {
            setOrder(null);
            setFailed(false);
            setAttempt(n => n + 1);
          }}>Try again</button>
        </p>
      )}
      {order && (
        <>
          <p className="mt-2 mb-6 text-sm text-[var(--theme-muted)]">
            {order.releases.length === 0 ? "No studio albums listed yet." :
              `${order.curated ? "Curated order" : "Oldest first"} · ${order.releases.length} ${order.releases.length === 1 ? "studio album" : "studio albums"}`}
          </p>
          <ol aria-label="Listen Order">
            {order.releases.map(({ id: releaseId, title, artwork, year, type }, index) => (
              <li key={releaseId} className="relative before:absolute before:left-4 before:inset-y-0 before:w-px before:bg-[var(--theme-border)] first:before:top-1/2 last:before:bottom-1/2">
                <Link href={`/album/${releaseId}`} prefetch={false} className="group relative flex items-center gap-3 py-3 sm:gap-5 rounded-xl hover:bg-[var(--theme-surface)] focus-visible:outline-offset-2">
                  <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-[var(--theme-border)] bg-[var(--theme-bg)] text-xs font-semibold tabular-nums text-[var(--theme-accent)]">{index + 1}</span>
                  <span className="relative grid size-14 sm:size-[72px] shrink-0 place-items-center overflow-hidden rounded-lg bg-[var(--theme-card)] text-[var(--theme-muted)]">
                    <Disc3 aria-hidden="true" />
                    {/* The Cover Art Archive redirects to multiple image hosts. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt="" src={artwork} loading="lazy" onError={e => { e.currentTarget.hidden = true; }} className="absolute inset-0 h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 grow">
                    <h2 className="text-lg sm:text-xl font-semibold leading-tight break-words group-hover:text-[var(--theme-accent)]">{title}</h2>
                    <p className="mt-1 text-sm text-[var(--theme-muted)]">{year || "Year unknown"} · {type}</p>
                  </div>
                  <ChevronRight aria-hidden="true" size={17} className="mr-1 shrink-0 text-[var(--theme-muted)]" />
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
