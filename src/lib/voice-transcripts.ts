export type VoiceRole = "user" | "north";
export type VoiceFragment = { text: string; start?: number; end?: number };
export type VoiceTurn = { id: string; role: VoiceRole; fragments: VoiceFragment[] };

/** Session-relative timestamps keep late captions attached to their original speaker. */
export function collectVoiceFragment(
  turns: VoiceTurn[], role: VoiceRole, fragment: VoiceFragment, newId: string,
): VoiceTurn[] {
  if (!fragment.text.trim()) return turns;
  let index = -1;
  if (fragment.start !== undefined) {
    index = turns.findIndex((turn, i) => {
      if (turn.role !== role) return false;
      const first = turn.fragments[0]?.start;
      const last = turn.fragments.at(-1)?.end;
      if (first === undefined || last === undefined) return false;
      const nextStart = turns[i + 1]?.fragments[0]?.start;
      return fragment.start !== undefined && fragment.start >= first &&
        fragment.start <= last + 1200 && (nextStart === undefined || fragment.start < nextStart);
    });
  } else if (turns.at(-1)?.role === role) {
    index = turns.length - 1;
  }
  if (index < 0) {
    return [...turns, { id: newId, role, fragments: [fragment] }].sort((a, b) =>
      (a.fragments[0]?.start ?? Infinity) - (b.fragments[0]?.start ?? Infinity));
  }
  return turns.map((turn, i) => {
    if (i !== index) return turn;
    const fragments = [...turn.fragments];
    const correction = fragment.start === undefined ? -1 : fragments.findIndex(f =>
      f.start === fragment.start && f.end === fragment.end);
    if (correction >= 0) fragments[correction] = fragment;
    else fragments.push(fragment);
    fragments.sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
    return { ...turn, fragments };
  });
}

export const voiceTurnText = (turn: VoiceTurn) => turn.fragments.map(f => f.text).join("").trim();