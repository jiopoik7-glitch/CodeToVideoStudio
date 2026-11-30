import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  createUuid,
  migrateStudioProjectJson,
  type StudioProject,
} from '../../src/shared/projectTypes';
import type { RecoverySnapshot } from '../../src/shared/ipcTypes';
import { parseProjectMetadata, resolveSyncedTitle } from '../../src/shared/metadataParser';
import { ALL_TEMPLATES, FEATURE_DEMOS } from '../../src/shared/masterPromptV50';

const MAX_IMPORT_JSON_BYTES = 2 * 1024 * 1024; // 2 MiB safety limit

function sanitizeProjectId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length > 128) {
    throw new Error('Invalid projectId format.');
  }
  return cleaned;
}

/**
 * Atomic file write matching Android ProjectRepository.kt:
 * write to .tmp -> fsync -> atomic rename over destination.
 */
export function writeFileAtomicSync(destPath: string, data: string | Buffer): void {
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${destPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o600);
    if (typeof data === 'string') {
      fs.writeFileSync(fd, data, 'utf8');
    } else {
      fs.writeFileSync(fd, data);
    }
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw new Error(`Atomic write failed for ${path.basename(destPath)}: ${(err as Error).message}`);
  }
}

export function createStarterProjectFromScript(script: string, fallbackName = 'Studio Craft v5.0'): StudioProject {
  const meta = parseProjectMetadata(script);
  const now = Date.now();
  return migrateStudioProjectJson({
    projectId: createUuid(),
    schemaVersion: Math.max(meta.schemaVersion, 50),
    name: resolveSyncedTitle(fallbackName, meta.title),
    script,
    width: 1080,
    height: 1920,
    fps: 30,
    durationSeconds: meta.defaultDurationSeconds ?? 12,
    seed: meta.seed ?? 1337,
    colorGrade: meta.colorGrade ?? 'none',
    props: meta.props,
    scenes: meta.scenes,
    subtitles: meta.subtitles,
    audio: {
      enabled: true,
      ambienceType: meta.audioAmbience ?? 'warm_editorial_hum',
      musicBed: meta.musicBed ?? 'editorial_minimal_pad',
      sfxCues: meta.sfxCues,
    },
    createdAtEpochMs: now,
    updatedAtEpochMs: now,
  });
}

export class ProjectStore {
  public readonly projectsDir: string;
  public readonly recoveryPath: string;

  constructor(private readonly rootDir: string) {
    this.projectsDir = path.join(rootDir, 'projects');
    this.recoveryPath = path.join(rootDir, 'recovery-snapshot.json');
    fs.mkdirSync(this.projectsDir, { recursive: true });
  }

  private resolveProjectPath(projectId: string): string {
    const safeId = sanitizeProjectId(projectId);
    const full = path.resolve(this.projectsDir, `${safeId}.json`);
    const resolvedBase = path.resolve(this.projectsDir) + path.sep;
    if (!full.startsWith(resolvedBase)) {
      throw new Error('Blocked path traversal attempt on project store.');
    }
    return full;
  }

  public save(project: StudioProject): StudioProject {
    const normalized = migrateStudioProjectJson(project as unknown as Record<string, unknown>);
    const updated: StudioProject = {
      ...normalized,
      projectId: sanitizeProjectId(normalized.projectId),
      updatedAtEpochMs: Date.now(),
    };
    const dest = this.resolveProjectPath(updated.projectId);
    writeFileAtomicSync(dest, JSON.stringify(updated, null, 2));
    return updated;
  }

  public list(): StudioProject[] {
    if (!fs.existsSync(this.projectsDir)) return [];
    const files = fs.readdirSync(this.projectsDir).filter((f) => f.endsWith('.json'));
    const projects: StudioProject[] = [];
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(this.projectsDir, file), 'utf8');
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        projects.push(migrateStudioProjectJson(parsed));
      } catch {
        // Ignore corrupted individual files rather than crashing the workspace
      }
    }
    return projects.sort((a, b) => b.updatedAtEpochMs - a.updatedAtEpochMs);
  }

  public getById(projectId: string): StudioProject | null {
    try {
      const p = this.resolveProjectPath(projectId);
      if (!fs.existsSync(p)) return null;
      const raw = fs.readFileSync(p, 'utf8');
      return migrateStudioProjectJson(JSON.parse(raw) as Record<string, unknown>);
    } catch {
      return null;
    }
  }

  public loadOrCreateDefault(): StudioProject[] {
    const existing = this.list();
    if (existing.length > 0) return existing;

    const firstDemo = FEATURE_DEMOS[0]?.demoScript ?? ALL_TEMPLATES[0]?.script ?? '';
    const starter = createStarterProjectFromScript(firstDemo, 'Swiss Editorial Safe-Zone (v5.0)');
    this.save(starter);
    return [starter];
  }

  public delete(projectId: string): boolean {
    const dest = this.resolveProjectPath(projectId);
    if (fs.existsSync(dest)) {
      fs.unlinkSync(dest);
      return true;
    }
    return false;
  }

  public duplicate(projectId: string): StudioProject {
    const source = this.getById(projectId);
    if (!source) {
      throw new Error(`Project not found: ${projectId}`);
    }
    const now = Date.now();
    return this.save({
      ...source,
      projectId: createUuid(),
      name: `${source.name} (Copy)`,
      createdAtEpochMs: now,
      updatedAtEpochMs: now,
    });
  }

  public importFromJsonString(jsonText: string): StudioProject {
    const bytes = Buffer.byteLength(jsonText, 'utf8');
    if (bytes > MAX_IMPORT_JSON_BYTES) {
      throw new Error(`Project file exceeds ${MAX_IMPORT_JSON_BYTES} bytes limit.`);
    }
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const migrated = migrateStudioProjectJson(parsed);
    const now = Date.now();
    return this.save({
      ...migrated,
      projectId: createUuid(),
      name: `${migrated.name} (Imported)`,
      createdAtEpochMs: now,
      updatedAtEpochMs: now,
    });
  }

  public exportToJsonString(project: StudioProject): string {
    const normalized = migrateStudioProjectJson(project as unknown as Record<string, unknown>);
    return JSON.stringify(normalized, null, 2);
  }

  public saveRecoverySnapshot(project: StudioProject): void {
    const snap: RecoverySnapshot = {
      projectId: project.projectId,
      projectName: project.name,
      savedAtEpochMs: Date.now(),
      project: migrateStudioProjectJson(project as unknown as Record<string, unknown>),
    };
    writeFileAtomicSync(this.recoveryPath, JSON.stringify(snap, null, 2));
  }

  public getRecoverySnapshot(): RecoverySnapshot | null {
    if (!fs.existsSync(this.recoveryPath)) return null;
    try {
      const raw = fs.readFileSync(this.recoveryPath, 'utf8');
      const parsed = JSON.parse(raw) as RecoverySnapshot;
      if (!parsed || !parsed.project) return null;
      return {
        ...parsed,
        project: migrateStudioProjectJson(parsed.project as unknown as Record<string, unknown>),
      };
    } catch {
      return null;
    }
  }

  public clearRecoverySnapshot(): void {
    if (fs.existsSync(this.recoveryPath)) {
      fs.unlinkSync(this.recoveryPath);
    }
  }
}
