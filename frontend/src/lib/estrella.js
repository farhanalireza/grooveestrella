// Editorial starting points when the recommendation catalogue has no rows.
const selections = {
  focus: {
    line: "Let’s leave some space for thought. Start with a steady pulse and no lyrics.",
    songs: ["Tycho – Awake", "Nils Frahm – Says", "Bonobo – Kiara"],
  },
  quiet: {
    line: "A little company for a heavy night. I’d start with a close voice and a slow guitar.",
    songs: ["Nick Drake – Pink Moon", "Bon Iver – Holocene", "The Paper Kites – Bloom"],
  },
  energy: {
    line: "Start with the drums. By the second track, let the bass take over.",
    songs: ["The Chemical Brothers – Galvanize", "Justice – Genesis", "Daft Punk – Harder Better Faster Stronger"],
  },
  warm: {
    line: "For a slow dance, I’d put a little soul on first.",
    songs: ["Sade – By Your Side", "Al Green – Let's Stay Together", "Etta James – At Last"],
  },
  bright: {
    line: "A little sunshine in the rhythm section. Try these with the windows open.",
    songs: ["Bill Withers – Lovely Day", "Stevie Wonder – Sir Duke", "Jungle – Back On 74"],
  },
  discovery: {
    line: "Let’s try three different textures. Start with guitar, drift into electronics, then come back to soul.",
    songs: ["Khruangbin – August 10", "Four Tet – Two Thousand and Seventeen", "Cleo Sol – When I'm in Your Arms"],
  },
};

export function selectStartingPoint({ emotions = [], activities = [] }) {
  const cues = [...activities, ...emotions].join(" ");
  if (/workout|gym|exercise|running|energetic|motivated|party|dance/.test(cues)) return selections.energy;
  if (/study|studying|work|coding|focus|reading|relaxed|sleep|meditat/.test(cues)) return selections.focus;
  if (/sad|melancholy|nostalgic/.test(cues)) return selections.quiet;
  if (/romantic|date/.test(cues)) return selections.warm;
  if (/happy/.test(cues)) return selections.bright;
  return selections.discovery;
}
