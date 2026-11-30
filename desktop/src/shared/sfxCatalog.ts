import {
  BGM_PRESETS_DATA,
  BUNDLED_WAV_IDS,
  SFX_CATALOG_DATA,
  SFX_CATEGORY_TITLES,
  type RawBgmPreset,
  type RawSfxEntry,
} from '../data/generated/sfxCatalogData';

export type SfxEntry = RawSfxEntry;
export type BgmPresetEntry = RawBgmPreset;

export const BGM_PRESETS: readonly BgmPresetEntry[] = BGM_PRESETS_DATA;
export const SFX_ALL: readonly SfxEntry[] = SFX_CATALOG_DATA;
export const SFX_ONLY: readonly SfxEntry[] = SFX_CATALOG_DATA.filter((e) => !e.isAmbience);
export const AMBIENCE_ONLY: readonly SfxEntry[] = SFX_CATALOG_DATA.filter((e) => e.isAmbience);
export const CATEGORY_TITLES = SFX_CATEGORY_TITLES;
export const BUNDLED_WAV_SET: ReadonlySet<string> = new Set(BUNDLED_WAV_IDS);

const IMPACT_ID_SET: ReadonlySet<string> = new Set(
  SFX_CATALOG_DATA.filter((e) => e.isImpact).map((e) => e.id.toLowerCase())
);

const BY_ID_MAP: ReadonlyMap<string, SfxEntry> = new Map(
  SFX_CATALOG_DATA.map((e) => [e.id.toLowerCase(), e])
);

export function findSfxById(id: string): SfxEntry | undefined {
  return BY_ID_MAP.get(id.trim().toLowerCase());
}

export function isImpactSfx(id: string): boolean {
  return IMPACT_ID_SET.has(id.trim().toLowerCase());
}

export function getSfxCategories(): Array<{ id: string; title: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of SFX_CATALOG_DATA) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }
  return Object.entries(SFX_CATEGORY_TITLES).map(([id, title]) => ({
    id,
    title,
    count: counts.get(id) ?? 0,
  }));
}

export function searchSfxCatalog(query: string, category?: string): readonly SfxEntry[] {
  const q = query.trim().toLowerCase();
  return SFX_CATALOG_DATA.filter((entry) => {
    if (category && category !== 'ALL' && entry.category !== category) return false;
    if (!q) return true;
    return (
      entry.id.toLowerCase().includes(q) ||
      entry.desc.toLowerCase().includes(q) ||
      entry.categoryTitle.toLowerCase().includes(q)
    );
  });
}

export function buildCompactSfxPromptList(): string {
  const lines: string[] = [];
  for (const [catId, catTitle] of Object.entries(SFX_CATEGORY_TITLES)) {
    const ids = SFX_CATALOG_DATA.filter((e) => e.category === catId)
      .map((e) => e.id)
      .join(', ');
    lines.push(`- **${catTitle}**: ${ids}`);
  }
  const bgmIds = BGM_PRESETS.filter((b) => b.id !== 'none')
    .map((b) => `${b.id} (${b.bpm} BPM)`)
    .join(', ');
  lines.push(`- **Procedural BGM (\`music.bed\`)**: ${bgmIds}`);
  return lines.join('\n');
}
