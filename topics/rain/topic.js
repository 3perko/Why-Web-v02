// Language-neutral data of the topic "Where does rain come from?".
// No reader-facing text lives here: every text is in content/<lang>/topics/rain.json.
export default {
  id: 'rain',
  category: 'water',
  accent: '#4fb6f0',
  related: ['snowflakes', 'lightning', 'rainbow', 'salty-sea', 'tides', 'blue-sky'],
  glossary: ['water-cycle', 'evaporation', 'transpiration', 'water-vapour', 'condensation', 'precipitation', 'relative-humidity', 'dew-point',
    'saturation-vapour-pressure', 'condensation-nucleus', 'adiabatic-cooling', 'lifting-condensation-level', 'coalescence', 'bergeron-process',
    'supercooled-water', 'terminal-velocity', 'latent-heat', 'rain-shadow', 'groundwater', 'runoff', 'updraft', 'radar-reflectivity', 'residence-time'],
  figures: ['kitchen-rain', 'drop-journey', 'water-cycle', 'rain-shadow', 'rain-snow-hail', 'saturation-curve', 'kohler-curve', 'drop-sizes', 'water-budget'],

  levels: {
    1: {
      steps: ['sea', 'up', 'cloud', 'rain', 'river', 'remember'],
      simulations: ['rain'],
      // quiz type "tap": the reader taps one of the named targets in the scene
      quiz: [
        { id: 'who-warms', type: 'tap', targets: ['sun', 'cloud'], answer: 'sun' },
        { id: 'where-rain', type: 'tap', targets: ['cloud', 'sea'], answer: 'cloud' },
        { id: 'where-home', type: 'tap', targets: ['sea', 'hill'], answer: 'sea' },
      ],
    },
    2: {
      steps: ['cycle', 'evaporation', 'cloud', 'falling', 'mountains', 'ground', 'remember'],
      simulations: ['evaporation', 'falling', 'mountains'],
      quiz: [
        { id: 'cloud-made', type: 'choice', answer: 1 },
        { id: 'engine', type: 'choice', answer: 0 },
        { id: 'rain-shadow', type: 'choice', answer: 2 },
        { id: 'hail', type: 'choice', answer: 1 },
        { id: 'old-water', type: 'choice', answer: 2 },
      ],
    },
    3: {
      steps: ['budget', 'saturation', 'lifting', 'nuclei', 'sizes', 'growth', 'engine', 'measuring', 'open'],
      simulations: ['saturation', 'lifting', 'sizes', 'measuring'],
      quiz: [
        // numeric estimate: any guess is accepted; "close" means within the tolerance (a fraction of the answer)
        { id: 'residence', type: 'estimate', answer: 9, min: 0, max: 60, step: 1, tolerance: 0.25 },
        { id: 'clausius', type: 'choice', answer: 1 },
        { id: 'shape', type: 'choice', answer: 2 },
        { id: 'no-nuclei', type: 'choice', answer: 1 },
        { id: 'bergeron', type: 'choice', answer: 0 },
      ],
    },
  },
};
