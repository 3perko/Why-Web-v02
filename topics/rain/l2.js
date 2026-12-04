// Where does rain come from, level 2: composed of two parts, each with its own places (see l2-land.js and l2-sky.js).
// A part exports default function part(L, places) and returns { steps: [{ id, cam, enter() }], quiz?, quizScene? }.
import { placeSwitcher } from '../../core/places.js';
import partLand from './l2-land.js';
import partSky from './l2-sky.js';

export default async function build(L) {
  const places = placeSwitcher(L);
  const parts = [await partLand(L, places), await partSky(L, places)];
  return {
    steps: parts.flatMap((p) => p.steps),
    quiz: Object.assign({}, ...parts.map((p) => p.quiz || {})),
    quizScene: parts.map((p) => p.quizScene).find(Boolean),
  };
}
