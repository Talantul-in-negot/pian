# Pian

Aplicație web pentru învățarea pianului: copilul cântă pe orgă, aplicația compară ce a cântat cu partitura.
Prima etapă este o pagină de test care confirmă că orga (Yamaha PSR-EW410) comunică cu laptopul prin MIDI.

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
- `src/practice.ts`, `src/PracticePanel.tsx` – modul „așteaptă”: pașii (notele care încep împreună, ambele mâini), note greșite, rezumat pe măsuri, doar o mână sau ambele. Testat.
- `src/timing.ts`, `src/metronome.ts`, `src/RhythmPanel.tsx` – modul cu tempo: metronom Web Audio cu numărătoare înainte, fiecare notă cântată e potrivită cu pasul cel mai apropiat în timp (fereastră de o jumătate de timp), se măsoară abaterea în ms. Testat.
- `src/curriculum.ts` – parcursul: 5 niveluri, 11 piese, scrise într-o notație scurtă și transformate în MusicXML (trec prin același parser ca un fișier încărcat). Teste verifică fiecare piesă (măsuri pline, note în ambitusul orgii).
- `src/progress.ts` – stelele (1 = ai terminat, 2 = ≥85% la „Aștept” sau ≥60% la „Cu tempo”, 3 = ritm ≥85% la viteza ≥75%), deblocarea (2 stele deschid piesa următoare), salvarea în browser. Doar cântatul cu ambele mâini dă stele. Testat.
- `src/LevelsPage.tsx`, `src/PracticeArea.tsx` – pagina Niveluri și zona de exersare comună cu Partituri.
- `src/robot.ts` – robotul comun (`shared/robotel.v2.js`, încărcat din `index.html` de pe talantul-in-negot.github.io): întrebări frecvente, reacții la rezultate, sărbătoare la stele noi. Fără scriptul (offline) aplicația merge la fel, doar fără robot.
- `src/Keyboard.tsx` – claviatura vizuală, cu clapele apăsate evidențiate după forța atingerii.

## Plan

1. Test conexiune MIDI (gata)
2. Încărcare partituri MusicXML (gata; MIDI urmează) și afișarea partiturii
3. Modul „așteaptă” (gata) și modul cu tempo și ritm (gata); urmează note colorate pe partitură
4. Niveluri, stele, progres (gata) cu robotul comun (gata)
5. Mai târziu: microfon pentru pian acustic, import din poză/PDF (OMR)

## Cum adaugi o piesă

În `src/curriculum.ts`, în lista `SPECS`, la nivelul dorit, o piesă arată așa (câte un șir pentru fiecare mână, măsurile separate cu `|`):

```ts
{ id: 'mary', title: 'Mary avea un mieluț', tempo: 72,
  rh: 'E4q D4q C4q D4q | E4q E4q E4h | ...', lh: 'C3w | ...' }
```

Note: literă, `#` sau `b`, octava (C4 = do central), durata `w h q e` (întreagă, doime, pătrime, optime), `.` după durată pentru punct,
`r` pentru pauză (`rq`), `C3h+G3h` pentru note simultane. Opțional `time: [3, 4]` și `fifths: 1` (un diez). Dacă o măsură nu are numărul corect de timpi,
aplicația și testele arată exact care.
