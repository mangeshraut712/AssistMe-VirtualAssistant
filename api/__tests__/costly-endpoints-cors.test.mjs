import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('cost-bearing endpoints use the shared origin allowlist', () => {
  for (const rel of ['tts.js', 'images/generate.js', 'chat.js']) {
    it(`${rel} does not send a wildcard CORS origin`, () => {
      const src = readFileSync(join(root, rel), 'utf8');
      expect(src).toContain('guardApiRequest(req');
      const guard = readFileSync(join(root, '_lib/security.js'), 'utf8');
      expect(guard).toContain("import { resolveAllowedOrigin } from '../cors.js'");
      expect(guard).not.toMatch(/Access-Control-Allow-Origin['"]?\s*:\s*['"]\*/);
      expect(src).not.toMatch(/Access-Control-Allow-Origin['"]?\s*:\s*['"]\*/);
    });
  }
});
