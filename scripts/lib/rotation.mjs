import { randomInt } from "node:crypto";

// Draw without replacement. Store only played IDs so reordering, adding or
// removing tracks doesn't invalidate the rest of the bag.
export function drawTrack(catalog, previous, slot, pick = randomInt) {
  if (!catalog.length) throw new Error("Rotation requires at least one track");
  const ids = catalog.map(track => track.appleId);
  const history = Array.isArray(previous?.played) ? previous.played : [];
  const last = history.at(-1);
  const played = new Set(history.filter(id => ids.includes(id)));
  if (previous?.slot === slot && played.has(last)) {
    return { slot, played: [...played] };
  }

  let choices = ids.filter(id => !played.has(id));
  if (!choices.length) {
    played.clear();
    // Exclude the last track for this draw only, not for the entire next bag.
    choices = ids.length === 1 ? ids : ids.filter(id => id !== last);
  }
  played.add(choices[pick(choices.length)]);
  return { slot, played: [...played] };
}
