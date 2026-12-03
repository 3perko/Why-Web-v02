// Placeholder: replaced by the real scenes of this part.
import { group } from '../../assets/shared/shapes.js';
export default function part(L, places) {
  const g = places.add('model', group(L.scene));
  return { steps: ['always-shining', 'spin', 'clock', 'speed', 'remember'].map((id) => ({ id, cam: { pos: [0, 3, 12], look: [0, 0, 0] }, enter() { places.show('model'); } })) };
}
