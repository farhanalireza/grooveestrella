import { Disc3, Mic2, Music2, BookOpen } from "lucide-react";
import { formats } from "@/lib/journalView";

export default function JournalTag({ type }) {
  const { label, color } = formats[type] || { label: "Entry", color: "#aaa" };
  const Icon = { artist: Mic2, album: Disc3, track: Music2 }[type] || BookOpen;
  return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
    style={{ background: color + "24" }}>
    <Icon size={13} style={{ color }} />{label}
  </span>;
}
