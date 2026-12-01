import {
  FEATURE_DEMOS_V50,
  MASTER_PROMPT_V50_RAW,
  STUDIO_TEMPLATES,
  WIZARD_FEATURES_V50,
  WIZARD_STYLES_V50,
  type FeatureDemoItem,
  type StudioTemplateItem,
  type WizardFeatureItem,
  type WizardStyleItem,
} from '../data/generated/templatesAndPrompts';
import { SKILL_MD_DOC } from '../data/generated/skillDoc';
import {
  AMBIENCE_ONLY,
  SFX_ALL,
  SFX_ONLY,
  buildCompactSfxPromptList,
} from './sfxCatalog';

export type { FeatureDemoItem, StudioTemplateItem, WizardFeatureItem, WizardStyleItem };

export const WIZARD_FEATURES = WIZARD_FEATURES_V50;
export const WIZARD_STYLES = WIZARD_STYLES_V50;
export const FEATURE_DEMOS = FEATURE_DEMOS_V50;
export const ALL_TEMPLATES = STUDIO_TEMPLATES;
export const SKILL_DOCUMENTATION = SKILL_MD_DOC;

export function buildCopyableMasterPromptV50(): string {
  const compactList = buildCompactSfxPromptList();
  return MASTER_PROMPT_V50_RAW
    .replace(/\$\{SfxCatalog\.ALL\.size\}/g, String(SFX_ALL.length))
    .replace(/\$\{SfxCatalog\.SFX_ONLY\.size\}/g, String(SFX_ONLY.length))
    .replace(/\$\{SfxCatalog\.AMBIENCE_ONLY\.size\}/g, String(AMBIENCE_ONLY.length))
    .replace(/\$\{SfxCatalog\.compactPromptList\(\)\}/g, compactList)
    .trim();
}

export interface WizardPromptInput {
  topic: string;
  aspectRatio: '9:16' | '16:9' | '1:1' | '4:5';
  durationSeconds: number;
  styleIndex: number;
  selectedFeatureIds: readonly string[];
  extraNotes?: string;
}

export function buildWizardPromptV50(input: WizardPromptInput): string {
  const style = WIZARD_STYLES[input.styleIndex] ?? WIZARD_STYLES[0];
  const chosenFeatures = WIZARD_FEATURES.filter((f) => input.selectedFeatureIds.includes(f.id));
  const topicText = input.topic.trim() || 'Video explainer profesional modern dengan animasi 2D & 3D';

  const featureBullets =
    chosenFeatures.length > 0
      ? chosenFeatures.map((f, idx) => `${idx + 1}. **${f.label}**: ${f.promptRule}`).join('\n')
      : '1. Gunakan komposisi bersih, ritme transisi sinematik `rm.fx`, dan audio SFX seimbang.';

  return [
    buildCopyableMasterPromptV50(),
    '',
    '---',
    '## BRIEF VIDEO SPESIFIK (WIZARD v5.0 DESKTOP)',
    `- **Topik / Cerita:** ${topicText}`,
    `- **Rasio Aspek:** ${input.aspectRatio}`,
    `- **Durasi Target:** ${input.durationSeconds} detik (schemaVersion: 50)`,
    `- **Gaya Visual Utama:** ${style.label} — ${style.directive}`,
    '',
    '### Fitur Wajib Diterapkan:',
    featureBullets,
    input.extraNotes?.trim() ? `\n### Catatan Tambahan Sutradara:\n${input.extraNotes.trim()}` : '',
    '',
    'Balas HANYA dengan 1 blok kode JavaScript lengkap siap pakai yang diawali `/*<studio-meta> ... </studio-meta>*/` dan tanpa teks penjelasan di luar blok kode.',
  ]
    .filter(Boolean)
    .join('\n');
}
