# Pian

Aplicație web pentru învățarea pianului: copilul cântă pe orgă, aplicația compară ce a cântat cu partitura.
Publicată la https://talantul-in-negot.github.io/pian/ (GitHub Pages, la fiecare push pe `master`).

## Rulare

```
npm install
npm run dev      # http://localhost:5173/pian/
npm test
npm run build
```

Conectează orga cu un cablu USB-A la USB-B în portul **USB TO HOST**, deschide aplicația în **Chrome sau Edge**
și apasă „Conectează orga”. Web MIDI nu există în Safari (nici pe iPad) și nici în Firefox fără extensie.

## Structură

- `src/midi.ts` – funcții pure: parsare mesaje MIDI (note on/off, canal 1-16), nume de note, ambitus 76 de clape (E1–G7). Testate.
- `src/useMidi.ts` – conectare la toate intrările MIDI (ascultă toate canalele, pentru modurile Split/Dual), note ținute, jurnal.
- `src/score.ts` – MusicXML (.musicxml, .xml, .mxl) în listă de note: acorduri, pauze, legato de prelungire, ambele mâini. Repetițiile nu sunt expandate. Testat.
- `src/scoreStore.ts`, `src/ScoresPage.tsx`, `src/ScoreView.tsx` – biblioteca de partituri (salvată în browser) și desenarea ei cu OpenSheetMusicDisplay.
- `src/practice.ts`, `src/PracticePanel.tsx` – modul „așteaptă”: pașii (notele care încep împreună), rezumat pe măsuri, o mână sau ambele. La o greșeală se merge mai departe după ce se termină atacul (150 ms); opțional se așteaptă nota corectă. Testat.
- `src/timing.ts`, `src/metronome.ts`, `src/RhythmPanel.tsx` – modul cu tempo: metronom Web Audio cu numărătoare înainte, fiecare notă e potrivită cu pasul cel mai apropiat în timp; notele în plus scad scorul. Testat.
- `src/curriculum.ts` – piesele, transcrise după partituri tipărite într-o notație scurtă și transformate în MusicXML (trec prin același parser ca un fișier încărcat). Teste verifică fiecare piesă (măsuri pline, note în ambitusul orgii).
- `src/PieceEditor.tsx`, `src/NotePopup.tsx`, `src/noteInput.ts`, `src/pieceEdits.ts` – modificarea pieselor: text, cântând la orgă sau cu clic pe note (degetație, cercuri, valoare, armură); rămân în browser.
- `src/midiFile.ts` – import MIDI (pauze, măsura fișierului).
- `src/progress.ts` – stelele (1 = terminat cu cel puțin 40%, 2 = ≥85% la „Aștept” sau ≥60% la „Cu tempo”, 3 = ritm ≥85% la viteza ≥75%) și istoricul pe piesă; toate piesele sunt deschise. Doar cântatul cu ambele mâini dă stele. Testat.
- `src/LevelsPage.tsx`, `src/PracticeArea.tsx` – pagina Niveluri și zona de exersare comună cu Partituri.
- `src/robot.ts` – robotul comun (`shared/robotel.v2.js`, încărcat din `index.html` de pe talantul-in-negot.github.io): întrebări frecvente, reacții la rezultate, sărbătoare la stele noi. Fără scriptul (offline) aplicația merge la fel, doar fără robot.
- `src/Keyboard.tsx` – claviatura vizuală, cu clapele apăsate evidențiate după forța atingerii.

## Plan

1. Test conexiune MIDI (gata)
2. Încărcare partituri MusicXML și MIDI și afișarea lor (gata)
3. Modul „așteaptă” (gata) și modul cu tempo și ritm (gata); urmează note colorate pe partitură
4. Piese, stele, progres, editor de piese (gata) cu robotul comun (gata)
5. Mai târziu: microfon pentru pian acustic, import din poză/PDF (OMR)

## Cum adaugi o piesă

În `src/curriculum.ts`, în lista `SPECS`, o piesă arată așa (câte un șir pentru fiecare mână, măsurile separate cu `|`):

```ts
{ id: 'mary', title: 'Mary avea un mieluț', tempo: 72,
  rh: 'E4q D4q C4q D4q | E4q E4q E4h | ...', lh: 'C3w | ...' }
```

Note: literă, `#` sau `b`, octava (C4 = do central), durata `w h q e s` (întreagă, doime, pătrime, optime, șaisprezecime), `.` după durată pentru punct,
`r` pentru pauză (`rq`), `C3h+G3h` pentru note simultane, `^1`…`^5` degetul, `!` cerc pe notă. Prima măsură poate fi incompletă. Opțional `time: [3, 4]`, `fifths: 1` (un diez) și `rows` (unde începe un rând nou). Dacă o măsură nu are numărul corect de timpi,
aplicația și testele arată exact care.
