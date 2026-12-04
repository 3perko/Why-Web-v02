// The catalogue: 25 categories and their topics. Language-neutral: names and titles are in content/<lang>/catalogue.json.
// A topic is { id, emoji, complete?, accent? }; only a Complete topic (proposal, section 8) is a link.
export const categories = [
  { id: 'space-and-sky', emoji: '🌌', accent: '#6b5bd6', topics: [
    { id: 'day-and-night', emoji: '🌗', complete: true, accent: '#ffb627' },
    { id: 'seasons', emoji: '🍂' }, { id: 'moon-phases', emoji: '🌙' },
    { id: 'black-hole', emoji: '🕳️' }, { id: 'rocket', emoji: '🚀' },
  ] },
  { id: 'planet-earth', emoji: '🌍', accent: '#b8693f', topics: [
    { id: 'volcano', emoji: '🌋' }, { id: 'earthquake', emoji: '🏚️' },
    { id: 'crystals', emoji: '💎' }, { id: 'round-earth', emoji: '🙃' },
  ] },
  { id: 'water', emoji: '💧', accent: '#2f8fd3', topics: [
    { id: 'tides', emoji: '🌊' }, { id: 'rain', emoji: '🌧️', complete: true, accent: '#4fb6f0' },
    { id: 'salty-sea', emoji: '🧂' }, { id: 'deep-sea', emoji: '🐙' },
  ] },
  { id: 'weather-and-climate', emoji: '🌦️', accent: '#dc9a1e', topics: [
    { id: 'blue-sky', emoji: '🌤️' }, { id: 'rainbow', emoji: '🌈' },
    { id: 'lightning', emoji: '🌩️' }, { id: 'snowflakes', emoji: '❄️' },
  ] },
  { id: 'plants-and-fungi', emoji: '🌿', accent: '#68a83e', topics: [
    { id: 'seeds', emoji: '🌻' }, { id: 'leaf-colours', emoji: '🍁' },
    { id: 'photosynthesis', emoji: '🍃' }, { id: 'mushrooms', emoji: '🍄' },
  ] },
  { id: 'animals-near-us', emoji: '🐾', accent: '#e5714f', topics: [
    { id: 'dogs-and-cats', emoji: '🐶' }, { id: 'hatching-chick', emoji: '🐣' },
    { id: 'tadpole-to-frog', emoji: '🐸' }, { id: 'bird-migration', emoji: '🐦' },
  ] },
  { id: 'animals-of-the-world', emoji: '🦁', accent: '#1f9e8c', topics: [
    { id: 'zebra-stripes', emoji: '🦓' }, { id: 'whales', emoji: '🐋' },
    { id: 'animal-records', emoji: '🐆' }, { id: 'polar-animals', emoji: '🐧' },
  ] },
  { id: 'insects-and-small-creatures', emoji: '🐝', accent: '#b9a623', topics: [
    { id: 'honey', emoji: '🍯' }, { id: 'butterfly', emoji: '🦋' },
    { id: 'spider-web', emoji: '🕸️' }, { id: 'fireflies', emoji: '✨' },
  ] },
  { id: 'prehistory-and-evolution', emoji: '🦕', accent: '#4aa85c', topics: [
    { id: 'dinosaurs', emoji: '🦖' }, { id: 'dinosaur-extinction', emoji: '☄️' },
    { id: 'fossils', emoji: '🦴' }, { id: 'ice-age', emoji: '🦣' },
  ] },
  { id: 'human-body', emoji: '🫀', accent: '#e05270', topics: [
    { id: 'heartbeat', emoji: '❤️' }, { id: 'breathing', emoji: '🫁' },
    { id: 'digestion', emoji: '🍽️' }, { id: 'baby-teeth', emoji: '🦷' },
  ] },
  { id: 'senses-and-brain', emoji: '🧠', accent: '#9a68d8', topics: [
    { id: 'sight', emoji: '👁️' }, { id: 'hearing', emoji: '👂' },
    { id: 'why-we-sleep', emoji: '😴' }, { id: 'optical-illusions', emoji: '🌀' },
  ] },
  { id: 'health-and-self-care', emoji: '🩺', accent: '#22a6b8', topics: [
    { id: 'germs', emoji: '🦠' }, { id: 'vaccines', emoji: '💉' },
    { id: 'brushing-teeth', emoji: '🪥' }, { id: 'healing', emoji: '🩹' },
  ] },
  { id: 'food', emoji: '🍎', accent: '#e8862e', topics: [
    { id: 'chocolate', emoji: '🍫' }, { id: 'bread', emoji: '🍞' },
    { id: 'why-we-eat', emoji: '🍴' }, { id: 'food-around-the-world', emoji: '🍜' },
  ] },
  { id: 'feelings-and-relationships', emoji: '💛', accent: '#d661a8', topics: [
    { id: 'crying-and-laughing', emoji: '😂' }, { id: 'fear', emoji: '😨' },
    { id: 'anger', emoji: '😠' }, { id: 'friendship', emoji: '🤝' },
  ] },
  { id: 'safety', emoji: '🚸', accent: '#e0554d', topics: [
    { id: 'crossing-the-road', emoji: '🚦' }, { id: 'fire-safety', emoji: '🧯' },
    { id: 'emergency-number', emoji: '📞' }, { id: 'getting-lost', emoji: '🧭' },
  ] },
  { id: 'energy-and-electricity', emoji: '⚡', accent: '#e3ad14', topics: [
    { id: 'electricity', emoji: '🔌' }, { id: 'battery', emoji: '🔋' },
    { id: 'wind-turbine', emoji: '🌬️' }, { id: 'solar-panels', emoji: '☀️' },
  ] },
  { id: 'forces-and-motion', emoji: '🎢', accent: '#4680e2', topics: [
    { id: 'gravity', emoji: '🍏' }, { id: 'magnets', emoji: '🧲' },
    { id: 'bicycle', emoji: '🚲' }, { id: 'bouncing-ball', emoji: '⚽' },
  ] },
  { id: 'light-sound-and-matter', emoji: '🔦', accent: '#b262cf', topics: [
    { id: 'sunset-colours', emoji: '🌇' }, { id: 'sound-and-echo', emoji: '🔊' },
    { id: 'atoms', emoji: '⚛️' }, { id: 'fire', emoji: '🔥' },
  ] },
  { id: 'transport', emoji: '🚗', accent: '#1fa3c2', topics: [
    { id: 'aeroplane', emoji: '✈️' }, { id: 'floating-ship', emoji: '🚢' },
    { id: 'trains', emoji: '🚆' }, { id: 'submarine', emoji: '🤿' },
  ] },
  { id: 'machines-at-home', emoji: '🏠', accent: '#d9654f', topics: [
    { id: 'fridge', emoji: '🧊' }, { id: 'toilet', emoji: '🚽' },
    { id: 'microwave', emoji: '🍲' }, { id: 'lock-and-key', emoji: '🔑' },
  ] },
  { id: 'computers-and-digital-world', emoji: '💻', accent: '#6a6ae0', topics: [
    { id: 'internet', emoji: '🌐' }, { id: 'robots', emoji: '🤖' },
    { id: 'artificial-intelligence', emoji: '🧩' }, { id: 'gps', emoji: '📍' },
  ] },
  { id: 'how-things-are-made', emoji: '🏭', accent: '#be7752', topics: [
    { id: 'paper', emoji: '📄' }, { id: 'house-building', emoji: '🏗️' },
    { id: 'firefighters', emoji: '🚒' }, { id: 'parcel-delivery', emoji: '📦' },
  ] },
  { id: 'time-numbers-and-money', emoji: '⏳', accent: '#a8a52c', topics: [
    { id: 'time-zones', emoji: '🕒' }, { id: 'calendar', emoji: '📅' },
    { id: 'numbers', emoji: '🔢' }, { id: 'money', emoji: '💰' },
  ] },
  { id: 'people-society-and-history', emoji: '🏛️', accent: '#cf6790', topics: [
    { id: 'languages', emoji: '🗣️' }, { id: 'pyramids', emoji: '🔺' },
    { id: 'festivals', emoji: '🎉' }, { id: 'castles', emoji: '🏰' },
  ] },
  { id: 'protecting-nature', emoji: '🌳', accent: '#3ea86c', topics: [
    { id: 'recycling', emoji: '♻️' }, { id: 'ocean-plastic', emoji: '🐢' },
    { id: 'endangered-animals', emoji: '🐼' }, { id: 'helping-nature', emoji: '🌱' },
  ] },
];
