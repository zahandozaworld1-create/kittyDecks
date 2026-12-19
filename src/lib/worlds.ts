// KittyDecks' own colour per world, used on card frames and filters. Text labels always accompany the colour.
const COLORS: [string, string][] = [
  ["Darkness Dragon", "#4b3b6b"], ["Star Dragon", "#2f6fb0"], ["Dragon", "#c0392b"], ["Danger", "#7a3e1d"],
  ["Magic", "#8e44ad"], ["Katana", "#3f4a55"], ["Ancient", "#2e7d4f"], ["Dungeon", "#a0742a"], ["Legend", "#b7950b"],
  ["Hero", "#1f8a8a"], ["Lost", "#5d6d7e"], ["Hundred Demons", "#6b2737"], ["Generic", "#7f8c8d"],
];
export function worldColor(world: string) {
  return COLORS.find(([k]) => world.includes(k))?.[1] ?? "#5b6470";
}
