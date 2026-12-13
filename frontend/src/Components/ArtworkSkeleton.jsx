export default function ArtworkSkeleton({ portrait = false }) {
  return (
    <div role="status" aria-label="Loading music" className="mx-auto max-w-2xl pb-32 motion-safe:animate-pulse">
      <div className={`mx-auto aspect-square bg-[var(--theme-surface)] ${portrait ? "w-full sm:w-80 sm:mt-10 sm:rounded-3xl" : "w-2/3 max-w-80 rounded-3xl mt-16"}`} />
      <div className="mx-auto mt-6 w-1/2 h-8 rounded-full bg-[var(--theme-border)]" />
      <div className="mx-auto mt-3 w-1/3 h-4 rounded-full bg-[var(--theme-border)]" />
      <div className="flex items-center gap-4 justify-center my-7">
        {[44, 60, 44].map((size, i) => <div key={i} style={{ width: size, height: size }} className="rounded-full bg-[var(--theme-border)]" />)}
      </div>
      {[62, 48, 74, 56].map(width => (
        <div key={width} className="flex gap-3 items-center mx-5 my-4">
          <div className="size-11 rounded-xl bg-[var(--theme-surface)]" />
          <div style={{ width: width + '%' }} className="h-4 rounded-full bg-[var(--theme-border)]" />
        </div>
      ))}
    </div>
  );
}
