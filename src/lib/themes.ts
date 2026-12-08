import { tr } from "./i18n";
/**
 * Themes and mascots.
 *
 * A theme is a full palette + type pairing + backdrop motif. Its colours live
 * in globals.css under `[data-palette="<id>"]`; this file only describes them
 * for pickers and says which mascot a theme suggests.
 *
 * A mascot is a skin for Pip: colours and an accessory. Pip's motion,
 * face and moods are shared by every skin (see BeeMascot.tsx).
 *
 * To add a theme: add an entry here, a `[data-palette]` block (light + dark)
 * in globals.css, and optionally a backdrop motif in AdaptiveBackground.
 */

export type ThemeId = "blossom" | "honeycomb" | "grove";
export type MascotId = "bumble" | "petal" | "honey" | "kitty";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  blurb: string;
  /** Swatches shown in the picker, dark → light. */
  swatches: string[];
  /** Mascot used when the person leaves Pip on "Match theme". */
  mascot: MascotId;
  /** Browser UI colour (light, dark). */
  themeColor: [string, string];
}

export const THEMES = (): ThemeDef[] => ([
  {
    id: "blossom",
    name: tr("Цвят", "Blossom"),
    blurb: tr("Нежно розово, роза и вино с черешов цвят, панделки и малки сърца.", "Soft pink, rose and wine with cherry blossom, bows and little hearts."),
    swatches: ["#3F1D30", "#8B6475", "#B8527E", "#D77FA1", "#F9DCE7"],
    mascot: "bumble",
    themeColor: ["#fcf0f4", "#1d1219"],
  },
  {
    id: "honeycomb",
    name: tr("Пчелна пита", "Honeycomb"),
    blurb: tr("Слънчев крем, мед и маргаритки с пчелни пити. Топла тема за всеки.", "Sunny cream, honey and daisies with honeycombs. A warm theme for everyone."),
    swatches: ["#2b2118", "#57473a", "#e39a00", "#ffc21a", "#fff3d9"],
    mascot: "honey",
    themeColor: ["#fffaf0", "#1c1915"],
  },
  {
    id: "grove",
    name: tr("Гора", "Grove"),
    blurb: tr("Горско зелено, камък и графит с борове, върхове и контурни линии.", "Forest green, stone and graphite with pines, peaks and contour lines."),
    swatches: ["#17201C", "#39463F", "#2F6652", "#8DB8A5", "#DCEBE3"],
    mascot: "honey",
    themeColor: ["#f1f3f0", "#151a17"],
  },
]);

export const DEFAULT_THEME: ThemeId = "blossom";

export function themeById(id: string | undefined): ThemeDef {
  return THEMES().find((t) => t.id === id) ?? THEMES()[0];
}

/**
 * Pip skins share one flat, sticker-like drawing (thick outline, flat fills,
 * no gradients), from the BeeReady logo reference. A skin only picks colours.
 */
export interface MascotSkin {
  /** Body plan. Bees get wings, antennae and a band; cats get ears, whiskers and a tail. Default "bee". */
  species?: "bee" | "cat";
  /** Outline, eyes, antennae, mouth line. */
  ink: string;
  /** Upper body (bee yellow, cat fur). */
  body: string;
  /** Lower body under the band (bee) or chest (cat). */
  belly: string;
  /** Bee band / cat tabby marks. */
  band: string;
  wing: string;
  /** The soft line across each wing. */
  wingLine: string;
  /** Inside of the ears (cat). */
  earInner?: string;
  /** Cat tail tip. */
  tailTip?: string;
  cheek: string;
  mouth: string;
  tongue: string;
  pollen: [string, string];
  halo: string;
  shadow: string;
  accessory: "none" | "flower" | "crown" | "bow";
  /** Flower / bow fill and its centre. */
  petal: string;
  petalCenter: string;
}

export interface MascotDef {
  id: MascotId;
  name: string;
  blurb: string;
  skin: MascotSkin;
}

export const MASCOTS = (): MascotDef[] => ([
  {
    id: "bumble",
    name: tr("Бъмбъл", "Bumble"),
    blurb: tr("Пчеличката на BeeReady: медено жълто, винена лента и розово цвете на главата.", "BeeReady's own bee: honey yellow, a wine stripe and a pink flower on her head."),
    skin: {
      ink: "#5a1632",
      body: "#fbb83c",
      belly: "#fff1d2",
      band: "#5a1632",
      wing: "#fde6ee",
      wingLine: "#eba3b8",
      cheek: "#f9a3ad",
      mouth: "#5a1632",
      tongue: "#f08a9a",
      pollen: ["#fbb83c", "#f9c4d2"],
      halo: "#f3b6c9",
      shadow: "#7a3a52",
      accessory: "flower",
      petal: "#fbcbd6",
      petalCenter: "#8c2f52",
    },
  },
  {
    id: "petal",
    name: tr("Венчелистче", "Petal"),
    blurb: tr("Нежно розово със сливова лента и малка корона от цветя.", "Soft pink with a plum stripe and a little flower crown."),
    skin: {
      ink: "#4e1f3a",
      body: "#f7c6d6",
      belly: "#fff3f7",
      band: "#4e1f3a",
      wing: "#ffffff",
      wingLine: "#e6a9bf",
      cheek: "#ee8fa6",
      mouth: "#4e1f3a",
      tongue: "#e87d95",
      pollen: ["#fbb83c", "#fde3a0"],
      halo: "#e9afc4",
      shadow: "#6d3552",
      accessory: "crown",
      petal: "#ffffff",
      petalCenter: "#fbb83c",
    },
  },
  {
    id: "honey",
    name: tr("Медена", "Honey"),
    blurb: tr("Слънчево медено жълто с какаови линии. Без излишни украси.", "Sunny honey yellow with cocoa lines. No extra frills."),
    skin: {
      ink: "#3b2716",
      body: "#ffc93d",
      belly: "#fff3cf",
      band: "#3b2716",
      wing: "#fff8e6",
      wingLine: "#f2c776",
      cheek: "#f7a07c",
      mouth: "#3b2716",
      tongue: "#ec7f63",
      pollen: ["#f3a91f", "#ffd766"],
      halo: "#ffcf5c",
      shadow: "#6b4a1a",
      accessory: "none",
      petal: "#fff3cf",
      petalCenter: "#f3a91f",
    },
  },
  {
    id: "kitty",
    name: tr("Коте", "Kitty"),
    blurb: tr("Кремаво коте с лилави ивици, къдрава опашка и розова панделка.", "A cream kitten with lilac stripes, a curly tail and a pink bow."),
    skin: {
      species: "cat",
      ink: "#5a1632",
      body: "#fff4ec",
      belly: "#ffffff",
      band: "#c99aac",
      wing: "#fde6ee",
      wingLine: "#eba3b8",
      earInner: "#f9c4d2",
      tailTip: "#c99aac",
      cheek: "#f9a3ad",
      mouth: "#5a1632",
      tongue: "#f08a9a",
      pollen: ["#f3b6c9", "#fde6ee"],
      halo: "#f3b6c9",
      shadow: "#7a3a52",
      accessory: "bow",
      petal: "#f7a8bf",
      petalCenter: "#5a1632",
    },
  },
]);

export function mascotById(id: string | undefined): MascotDef {
  return MASCOTS().find((m) => m.id === id) ?? MASCOTS()[0];
}

/** The mascot to show for a person's settings ("auto" follows the theme). */
export function resolveMascot(palette: string | undefined, mascot: string | undefined): MascotDef {
  if (mascot && mascot !== "auto") return mascotById(mascot);
  return mascotById(themeById(palette).mascot);
}
