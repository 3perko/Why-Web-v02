// Day and night, level 2: composed of two parts, each with its own places (see l2-model.js and l2-places.js).
// A part exports default function part(L, places) and returns { steps: [{ id, cam, enter() }], quiz?, quizScene? }.
import { placeSwitcher } from '../../core/places.js';
import partA from './l2-model.js';
import partB from './l2-places.js';

export default async function build(L) {
  const places = placeSwitcher(L);
  const parts = [await partA(L, places), await partB(L, places)];
  return {
    steps: parts.flatMap((p) => p.steps),
    quiz: Object.assign({}, ...parts.map((p) => p.quiz || {})),
    quizScene: parts.map((p) => p.quizScene).find(Boolean),
  };
}
