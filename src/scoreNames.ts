const SOLFEGE: Record<string, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

/**
 * Writes the name of every note (Do Re Mi...) into the MusicXML as a lyric, which the renderer
 * draws under the note. Existing lyrics are dropped so they do not collide with the names.
 * A chord gets one lyric with its names joined by "/". Returns the XML unchanged if it cannot be parsed.
 */
export function addNoteNames(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return xml;

  doc.querySelectorAll('note > lyric').forEach((l) => l.remove());

  const notes = Array.from(doc.getElementsByTagName('note'));
  for (let i = 0; i < notes.length; i++) {
    if (notes[i].getElementsByTagName('chord').length > 0) continue; // handled with the chord's first note
    const names: string[] = [];
    for (let j = i; j < notes.length && (j === i || notes[j].getElementsByTagName('chord').length > 0); j++) {
      const step = notes[j].getElementsByTagName('step')[0]?.textContent?.trim() ?? '';
      if (!SOLFEGE[step]) continue; // a rest or an unpitched note
      const alter = Number(notes[j].getElementsByTagName('alter')[0]?.textContent ?? 0);
      names.push(SOLFEGE[step] + (alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter)));
    }
    if (names.length === 0) continue;

    const lyric = doc.createElementNS(doc.documentElement.namespaceURI, 'lyric');
    const syllabic = doc.createElementNS(doc.documentElement.namespaceURI, 'syllabic');
    syllabic.textContent = 'single';
    const text = doc.createElementNS(doc.documentElement.namespaceURI, 'text');
    text.textContent = names.join('/');
    lyric.append(syllabic, text);
    notes[i].appendChild(lyric); // lyric comes after the other note children, as the MusicXML order requires
  }
  return new XMLSerializer().serializeToString(doc);
}
