import assert from "node:assert/strict";
import test from "node:test";
import { MusicNLPProcessor } from "../src/lib/nlpProcessor.js";
import { selectStartingPoint } from "../src/lib/estrella.js";

const processor = new MusicNLPProcessor();

for (const [prompt, firstArtist] of [
  ["Looking for chill study music", "Tycho"],
  ["I need energy for my workout", "The Chemical Brothers"],
  ["I'm feeling sad and need comfort", "Nick Drake"],
  ["Want something romantic", "Sade"],
  ["I am happy", "Bill Withers"],
]) {
  test(prompt, () => {
    const analysis = processor.process_user_message(prompt);
    const { songs, line } = selectStartingPoint(analysis);
    assert.ok(songs[0].startsWith(firstArtist));
    assert.equal(new Set(songs).size, 3);
    assert.ok(line.trim());
  });
}

test("unknown moods get a discovery set", () => {
  const result = selectStartingPoint({});
  assert.equal(result.songs.length, 3);
  assert.match(result.line, /textures/);
});
