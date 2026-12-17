import { isBlackKey, KEY_RANGE, noteName } from './midi';

const WHITE_W = 100 / countWhite(KEY_RANGE.low, KEY_RANGE.high); // percent of the width

function countWhite(low: number, high: number): number {
  let n = 0;
  for (let k = low; k <= high; k++) if (!isBlackKey(k)) n++;
  return n;
}

/** The PSR-EW410's 76 keys; pressed keys light up, stronger touch is a deeper colour. */
export function Keyboard({ held }: { held: ReadonlyMap<number, number> }) {
  const keys: { note: number; left: number; black: boolean }[] = [];
  let whiteIndex = 0;
  for (let note = KEY_RANGE.low; note <= KEY_RANGE.high; note++) {
    const black = isBlackKey(note);
    // a black key sits on the boundary between the previous white key and the next one
    keys.push({ note, black, left: black ? whiteIndex * WHITE_W - WHITE_W * 0.3 : whiteIndex * WHITE_W });
    if (!black) whiteIndex++;
  }

  return (
    <div className="keyboard" role="img" aria-label="Claviatura orgii, cu notele apăsate evidențiate">
      {keys
        .filter((k) => !k.black)
        .concat(keys.filter((k) => k.black))
        .map((k) => {
          const velocity = held.get(k.note);
          const style = {
            left: `${k.left}%`,
            width: `${k.black ? WHITE_W * 0.6 : WHITE_W}%`,
            ...(velocity ? { background: `hsl(150 70% ${75 - (velocity / 127) * 35}%)` } : {}),
          };
          return (
            <div
              key={k.note}
              className={`key ${k.black ? 'black' : 'white'}${velocity ? ' down' : ''}`}
              style={style}
              title={noteName(k.note)}
            />
          );
        })}
    </div>
  );
}
