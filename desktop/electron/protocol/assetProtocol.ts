import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';

export const STUDIO_ASSET_SCHEME = 'studio-asset';

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
};

export function registerStudioAssetPrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: STUDIO_ASSET_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
}

/**
 * Serves packaged app files (including /fonts/*.ttf hardcoded in 05_studio_2d_entry.js)
 * and whitelisted imported media files safely under studio-asset://app/* and studio-asset://media/*.
 */
export function registerStudioAssetHandler(opts: {
  appDistDir: string;
  mediaRegistry: Map<string, string>;
}): void {
  const resolvedAppRoot = path.resolve(opts.appDistDir);

  protocol.handle(STUDIO_ASSET_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      const host = url.hostname.toLowerCase();
      const decodedPathname = decodeURIComponent(url.pathname).replace(/^\/+/, '');

      if (host === 'media') {
        const assetId = decodedPathname.split('/')[0];
        const targetPath = opts.mediaRegistry.get(assetId);
        if (!targetPath || !fs.existsSync(targetPath)) {
          return new Response('Media asset not found', { status: 404 });
        }
        return net.fetch(pathToFileURL(targetPath).toString());
      }

      // Default host 'app': map directly onto dist/ (serves /index.html, /fonts/*.ttf, /libs/three.min.js, /engine/studio-engine.js)
      const relPath = decodedPathname || 'index.html';
      const candidate = path.resolve(resolvedAppRoot, relPath);
      if (!candidate.startsWith(resolvedAppRoot + path.sep) && candidate !== resolvedAppRoot) {
        return new Response('Forbidden path', { status: 403 });
      }
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
        return new Response(`Not found: ${relPath}`, { status: 404 });
      }

      const ext = path.extname(candidate).toLowerCase();
      const data = fs.readFileSync(candidate);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': MIME_MAP[ext] ?? 'application/octet-stream',
          'Cache-Control': 'no-cache',
        },
      });
    } catch (err) {
      return new Response(`Protocol error: ${(err as Error).message}`, { status: 500 });
    }
  });
}
