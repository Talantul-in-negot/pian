const SOLFEGE: Record<string, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

/**
 * Writes the name of every note (Do Re Mi...) into the MusicXML as a lyric, which the renderer
 * draws under the note. Existing lyrics are dropped so they do not collide with the names.
 * Notes of one staff struck together (a chord, or two voices) get one lyric with their names joined by "/". Returns the XML unchanged if it cannot be parsed.
 */
export function addNoteNames(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return xml;

  doc.querySelectorAll('note > lyric').forEach((l) => l.remove());

  const text = (el: Element, tag: string) => el.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';
  // the notes of each staff by the time they are struck, lowest first
  const struck: { note: Element; name: string; height: number }[][] = [];
  for (const measure of Array.from(doc.getElementsByTagName('measure'))) {
    const at = new Map<string, (typeof struck)[number]>();
    let pos = 0;
    let start = 0;
    for (const el of Array.from(measure.children)) {
      const duration = Number(text(el, 'duration')) || 0;
      if (el.localName === 'backup') pos -= duration;
      else if (el.localName === 'forward') pos += duration;
      else if (el.localName === 'note') {
        if (el.getElementsByTagName('chord').length === 0) {
          start = pos;
          pos += duration;
        }
        const step = text(el, 'step');
        if (!SOLFEGE[step]) continue; // a rest or an unpitched note
        const alter = Number(text(el, 'alter'));
        const key = `${text(el, 'staff')}:${start}`;
        const group = at.get(key) ?? [];
        if (!at.has(key)) {
          at.set(key, group);
          struck.push(group);
        }
        group.push({
          note: el,
          name: SOLFEGE[step] + (alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter)),
          height: Number(text(el, 'octave')) * 12 + 'C D EF G A B'.indexOf(step) + alter,
        });
      }
    }
  }

  for (const group of struck) {
    const names = [...group].sort((a, b) => a.height - b.height).map((n) => n.name);
    const lyric = doc.createElementNS(doc.documentElement.namespaceURI, 'lyric');
    const syllabic = doc.createElementNS(doc.documentElement.namespaceURI, 'syllabic');
    syllabic.textContent = 'single';
    const word = doc.createElementNS(doc.documentElement.namespaceURI, 'text');
    word.textContent = names.join('/');
    lyric.append(syllabic, word);
    group[0].note.appendChild(lyric); // lyric comes after the other note children, as the MusicXML order requires
  }
  return new XMLSerializer().serializeToString(doc);
}
