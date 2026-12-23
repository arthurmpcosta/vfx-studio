import type { Project } from '../model/project';

export const CATEGORIES = ['strikes', 'elements', 'energy', 'base'] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  strikes: 'Golpes',
  elements: 'Elementos',
  energy: 'Energia',
  base: 'Base',
};

/**
 * An entry of the library. Duration, canvas, layers and images are read from `project`, so
 * they cannot disagree with it; the thumbnail is the file named after `id`.
 */
export interface Preset {
  /** Stable: names the thumbnail and may be referred to by documents. */
  readonly id: string;
  readonly name: string;
  readonly nameEn: string;
  readonly category: Category;
  readonly family: string;
  /** What sets it apart inside the family, in a word or two. */
  readonly variation: string;
  readonly description: string;
  /** How the layers build the effect, for whoever wants to learn from it. */
  readonly construction: string;
  readonly tags: readonly string[];
  /** Most representative instant. */
  readonly thumbnailMs: number;
  readonly provenance: string;
  /** Increases when the composition changes. */
  readonly version: number;
  readonly project: Project;
}

/** Lower case, without accents. */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Every word of the query must appear somewhere in the entry, in any order. */
export function searchPresets(
  presets: readonly Preset[],
  query: string,
  category: Category | null = null,
): readonly Preset[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return presets.filter((preset) => {
    if (category && preset.category !== category) return false;
    const { name, nameEn, family, variation, description, construction, tags } = preset;
    const text = plain(
      [name, nameEn, family, variation, description, construction, CATEGORY_LABELS[preset.category], ...tags].join(' '),
    );
    return words.every((word) => text.includes(word));
  });
}

/** Entries of the same family together, in the order families first appear. */
export function groupByFamily(presets: readonly Preset[]): readonly { family: string; presets: readonly Preset[] }[] {
  const families = [...new Set(presets.map((preset) => preset.family))];
  return families.map((family) => ({ family, presets: presets.filter((preset) => preset.family === family) }));
}
