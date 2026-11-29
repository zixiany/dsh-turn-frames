/**
 * Host half of the Turn-frame plugin.
 *
 * The frame settings are presentation-only user data, so they never enter a
 * Session log. They live in one small JSON file owned by this package and are
 * served to the browser through one exact Fetch route on the authenticated
 * `/api` channel. Writes rewrite that one file; nothing else on disk is touched.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Route below `/api` that carries the frame settings. */
export const FRAMES_PATH = '/api/turn-frames/config'

/** Services required before the route can be registered. */
export const inject = ['connection']

/** Largest accepted body; the settings are a few hundred bytes. */
const MAX_BODY_BYTES = 64 * 1024

/** `#rgb` or `#rrggbb`. */
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

/** Default location: this package's own directory, never the user's home. */
function defaultStorePath() {
  return join(dirname(fileURLToPath(import.meta.url)), 'config.json')
}

/** Clamp one number into an inclusive integer range. */
function clampInt(value, min, max, fallback) {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, Math.round(numeric)))
}

/** Read one colour, keeping the fallback unless it is a valid hex string. */
function hexOr(value, fallback) {
  return typeof value === 'string' && HEX_RE.test(value) ? value.toLowerCase() : fallback
}

/**
 * Copy incoming settings into the canonical shape; invalid entries fall back
 * so a partial or newer client still loads here.
 * @param value - request body or file contents.
 * @returns the sanitized settings.
 */
function sanitize(value) {
  const source = value !== null && typeof value === 'object' ? value : {}
  const levels = source.levels !== null && typeof source.levels === 'object' ? source.levels : {}
  return {
    version: 1,
    enabled: source.enabled !== false,
    ink: hexOr(source.ink, '#80ac89'),
    accent: hexOr(source.accent, '#8088ff'),
    strength: clampInt(source.strength, 0, 100, 45),
    gap: clampInt(source.gap, 0, 100, 50),
    levels: {
      turn: levels.turn !== false,
      process: levels.process !== false,
      tool: levels.tool !== false,
    },
    markInputs: source.markInputs !== false,
  }
}

/**
 * Build one JSON response.
 * @param status - HTTP status.
 * @param body - JSON-compatible body.
 * @returns the response.
 */
function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/**
 * Read the settings from disk.
 * @param storePath - absolute path.
 * @returns the settings, or the reason they could not be read.
 */
async function readSettings(storePath) {
  let text
  try {
    text = await readFile(storePath, 'utf8')
  } catch (error) {
    if (error !== null && typeof error === 'object' && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
      return { ok: true, value: sanitize({}) }
    }
    return { ok: false, message: `${error && error.message ? error.message : String(error)}` }
  }
  try {
    return { ok: true, value: sanitize(JSON.parse(text)) }
  } catch (error) {
    // Report a corrupt file instead of replacing it with defaults.
    return { ok: false, message: `config file is not valid JSON: ${error && error.message ? error.message : String(error)}` }
  }
}

/**
 * Host plugin body: register the settings route.
 * @param ctx - host context.
 * @param config - optional `{ storePath }` from the bundle row.
 */
export function apply(ctx, config) {
  const configured = config !== null && typeof config === 'object' ? config.storePath : undefined
  const storePath = typeof configured === 'string' && configured.trim() !== '' ? configured.trim() : defaultStorePath()

  ctx.effect(() => ctx.connection.fetch.register({
    path: FRAMES_PATH,
    methods: ['GET', 'HEAD', 'POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      if (request.method === 'GET' || request.method === 'HEAD') {
        const result = await readSettings(storePath)
        return result.ok
          ? json(200, { ok: true, value: result.value })
          : json(500, { ok: false, error: { code: 'turn-frames/unreadable', message: result.message } })
      }
      if (request.method !== 'POST') {
        return json(405, { ok: false, error: { code: 'turn-frames/method', message: 'the settings accept GET and POST' } })
      }
      const declared = Number(request.headers.get('content-length') ?? '0')
      if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
        return json(413, { ok: false, error: { code: 'turn-frames/too-large', message: 'the settings exceed their size limit' } })
      }
      let body
      try {
        body = await request.json()
      } catch {
        return json(400, { ok: false, error: { code: 'turn-frames/invalid-json', message: 'the request body is not JSON' } })
      }
      const settings = sanitize(body)
      try {
        await mkdir(dirname(storePath), { recursive: true })
        await writeFile(storePath, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
      } catch (error) {
        return json(500, {
          ok: false,
          error: { code: 'turn-frames/unwritable', message: `${error && error.message ? error.message : String(error)}` },
        })
      }
      return json(200, { ok: true, value: settings })
    },
  }), 'turn-frames: settings route')
}
