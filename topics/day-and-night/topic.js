// Language-neutral data of the topic "Why do day and night alternate?".
// No reader-facing text lives here: every text is in content/<lang>/topics/day-and-night.json.
export default {
  id: 'day-and-night',
  category: 'space-and-sky',
  accent: '#ffb627',
  related: ['seasons', 'time-zones', 'moon-phases', 'tides', 'blue-sky', 'sunset-colours'],
  glossary: ['axis', 'rotation', 'orbit', 'equator', 'pole', 'hemisphere', 'latitude', 'longitude', 'meridian', 'terminator', 'twilight',
    'time-zone', 'utc', 'solar-day', 'sidereal-day', 'axial-tilt', 'declination', 'solstice', 'equinox', 'refraction', 'tidal-friction',
    'leap-second', 'foucault-pendulum', 'geostationary-orbit', 'circadian-rhythm'],
  figures: ['torch-and-ball', 'top-view', 'shadow-stick', 'sidereal-solar', 'daylight-geometry', 'twilight-angles', 'length-of-day', 'foucault-rate'],

  levels: {
    1: {
      steps: ['morning', 'evening', 'big-ball', 'turning', 'friends', 'remember'],
      simulations: ['turning'],
      // quiz type "tap": the reader taps one of the named targets in the scene
      quiz: [
        { id: 'who-shines', type: 'tap', targets: ['sun', 'moon'], answer: 'sun' },
        { id: 'where-night', type: 'tap', targets: ['dark', 'light'], answer: 'dark' },
        { id: 'what-turns', type: 'tap', targets: ['earth', 'sun'], answer: 'earth' },
      ],
    },
    2: {
      steps: ['always-shining', 'spin', 'clock', 'sky', 'speed', 'world', 'remember'],
      simulations: ['clock', 'world'],
      quiz: [
        { id: 'why-night', type: 'choice', answer: 1 },
        { id: 'one-turn', type: 'choice', answer: 0 },
        { id: 'direction', type: 'choice', answer: 2 },
        { id: 'opposite', type: 'choice', answer: 1 },
        { id: 'feel', type: 'choice', answer: 0 },
      ],
    },
    3: {
      steps: ['terminator', 'two-days', 'daylight', 'twilight', 'proof', 'slowing', 'timekeeping', 'open'],
      simulations: ['daylight', 'twilight', 'proof'],
      quiz: [
        { id: 'sidereal', type: 'choice', answer: 0 },
        // numeric estimate: any guess is accepted; "close" means within the tolerance (a fraction of the answer)
        { id: 'equator-speed', type: 'estimate', answer: 1670, min: 0, max: 5000, step: 10, tolerance: 0.15 },
        { id: 'locked', type: 'choice', answer: 2 },
        { id: 'pendulum-equator', type: 'choice', answer: 1 },
        { id: 'no-tilt', type: 'choice', answer: 0 },
      ],
    },
  },
};
