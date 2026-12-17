import { useEffect, useState } from 'react';
import { SCENES } from './backdropScenes';

/** How long each picture stays, in ms; the change itself is a slow fade (see .backdrop-slide in styles.css). */
const EVERY_MS = 20000;

/** Pictures of Bible people who played and sang to God, behind the page; they change every 20 seconds, fading into each other. */
export function Backdrop() {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * SCENES.length));
  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % SCENES.length), EVERY_MS);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <div className="backdrop" aria-hidden="true">
        {SCENES.map((scene, i) => (
          <div key={i} className={`backdrop-slide${i === index ? ' on' : ''}`}>
            <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" dangerouslySetInnerHTML={{ __html: scene.svg }} />
          </div>
        ))}
      </div>
      {/* a separate layer above the page, in the bottom left corner, so the cards never cover it */}
      <p className="backdrop-caption" key={index}>
        {SCENES[index].caption}
      </p>
    </>
  );
}
