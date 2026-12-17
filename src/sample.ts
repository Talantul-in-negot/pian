/** A built-in four-measure piece, so the app can be tried without a file. */

const note = (step: string, octave: number, duration: number, type: string, staff: 1 | 2) =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>` +
  `<voice>${staff}</voice><type>${type}</type><staff>${staff}</staff></note>`;

const right = (...n: [string, number, number, string][]) => n.map(([s, o, d, t]) => note(s, o, d, t, 1)).join('');
const left = (...n: [string, number, number, string][]) => n.map(([s, o, d, t]) => note(s, o, d, t, 2)).join('');
const measure = (no: number, rh: string, lh: string, first = '') =>
  `<measure number="${no}">${first}${rh}<backup><duration>4</duration></backup>${lh}</measure>`;

const FIRST =
  '<attributes><divisions>1</divisions><key><fifths>0</fifths></key>' +
  '<time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>' +
  '<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' +
  '</attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>' +
  '<per-minute>80</per-minute></metronome></direction-type><sound tempo="80"/></direction>';

export const SAMPLE_XML =
  '<?xml version="1.0" encoding="UTF-8"?>' +
  '<score-partwise version="3.1"><work><work-title>Twinkle, Twinkle (exemplu)</work-title></work>' +
  '<part-list><score-part id="P1"><part-name>Pian</part-name></score-part></part-list><part id="P1">' +
  measure(1, right(['C', 4, 1, 'quarter'], ['C', 4, 1, 'quarter'], ['G', 4, 1, 'quarter'], ['G', 4, 1, 'quarter']), left(['C', 3, 4, 'whole']), FIRST) +
  measure(2, right(['A', 4, 1, 'quarter'], ['A', 4, 1, 'quarter'], ['G', 4, 2, 'half']), left(['F', 3, 4, 'whole'])) +
  measure(3, right(['F', 4, 1, 'quarter'], ['F', 4, 1, 'quarter'], ['E', 4, 1, 'quarter'], ['E', 4, 1, 'quarter']), left(['C', 3, 4, 'whole'])) +
  measure(4, right(['D', 4, 1, 'quarter'], ['D', 4, 1, 'quarter'], ['C', 4, 2, 'half']), left(['G', 2, 2, 'half'], ['C', 3, 2, 'half'])) +
  '</part></score-partwise>';
