import { Calendar, MapPin } from "lucide-react";
import CountryFlag from "./CountryFlag";

export function ArtistHistory({ profile }) {
  const { history, location } = profile;
  return (
    <>
      {location && location !== history[0]?.place && (
        <span className="flex items-center gap-1.5">
          <MapPin size={14} className="text-[var(--theme-accent)] shrink-0" />
          <CountryFlag country={location} />
        </span>
      )}
      {history.map(({ label, year, place }) => (
        <span key={label} className="flex items-center gap-1.5">
          <Calendar size={14} className="text-[var(--theme-accent)] shrink-0" />
          <span>
            {label}{year && ` ${year}`}{place && <> in <CountryFlag country={place} /></>}
          </span>
        </span>
      ))}
    </>
  );
}

export function ArtistFacts({ profile }) {
  return profile.facts.map(({ label, value, place }) => (
    <div key={label} className="p-4 rounded-2xl bg-[var(--theme-surface)]/70 border border-[var(--theme-border)]/60 space-y-1">
      <dt className="text-xs font-semibold text-[var(--theme-muted)]">{label}</dt>
      <dd className="text-sm sm:text-base font-bold text-[var(--theme-fg)]">
        {place ? <CountryFlag country={value} /> : value}
      </dd>
    </div>
  ));
}
