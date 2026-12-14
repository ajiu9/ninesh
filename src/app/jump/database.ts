import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { rootPath } from '../../constants'

const DB_PATH = path.join(rootPath, 'jump.json')
const DB_TMP_PATH = path.join(rootPath, 'jump.json.tmp')
const MAX_TOTAL_WEIGHT = 10_000
const DECAY_FACTOR = 0.9

/**
 * Patterns for paths that should be excluded from jump database.
 * These are typically toolchain binary directories, not user work directories.
 */
const EXCLUDED_PATTERNS = [
  // Version managers: the directory itself and everything below it. The
  // trailing `([/\\]|$)` matters - a bare `[/\\]` requires a separator *after*
  // the name, so the root directory (`~/.nvm`) never matched (#36).
  /[/\\]\.nvm([/\\]|$)/, // Node Version Manager
  /[/\\]\.pyenv([/\\]|$)/, // Python Version Manager
  /[/\\]\.rbenv([/\\]|$)/, // Ruby Version Manager
  /[/\\]\.sdkman([/\\]|$)/, // SDK Manager
  /[/\\]\.cargo[/\\]bin([/\\]|$)/, // Rust Cargo bin
  /[/\\]\.goenv([/\\]|$)/, // Go Version Manager
  /[/\\]\.jenv([/\\]|$)/, // Java Version Manager

  // Binary directories (usually not user's working directories)
  /[/\\]bin$/, // Any path ending with /bin
  /[/\\]sbin$/, // System binary directories

  // System paths
  /^[/\\]usr[/\\]local[/\\]bin$/,
  /^[/\\]usr[/\\]bin$/,
  /^[/\\]bin$/,
  /^[/\\]sbin$/,

  // User-local binary directories
  /[/\\]\.local[/\\]bin$/, // ~/.local/bin
]

/**
 * Check if a path should be excluded from the jump database.
 */
export function shouldExclude(dirPath: string): boolean {
  return EXCLUDED_PATTERNS.some(pattern => pattern.test(dirPath))
}

export interface Entry {
  weight: number
  lastVisited: number
}

export interface Database {
  entries: Record<string, Entry>
}

/**
 * Canonical form of a directory key.
 *
 * Windows keeps its native `C:\Users\me\Code` spelling everywhere else (fs,
 * process.cwd()), but the database stores `/` separators so that matching can
 * split on a single separator — see match.ts. On POSIX the path is left
 * untouched (a literal backslash is a legal filename character there).
 */
export function toDbKey(dirPath: string): string {
  const resolved = path.resolve(dirPath)
  return process.platform === 'win32' ? resolved.replace(/\\/g, '/') : resolved
}

/**
 * Rewrite legacy backslash keys (`C:\Users\me\Code`) written by versions
 * before the normalisation above. Returns true when the db was changed so the
 * caller can persist it.
 */
export function migrateSeparators(db: Database): boolean {
  let changed = false

  for (const [key, entry] of Object.entries(db.entries)) {
    if (!key.includes('\\'))
      continue

    const normalized = key.replace(/\\/g, '/')
    const existing = db.entries[normalized]

    // Same directory may have been recorded with both spellings
    if (existing) {
      existing.weight = Math.max(existing.weight, entry.weight)
      existing.lastVisited = Math.max(existing.lastVisited, entry.lastVisited)
    }
    else
      db.entries[normalized] = entry

    delete db.entries[key]
    changed = true
  }

  return changed
}

function validate(db: unknown): db is Database {
  if (!db || typeof db !== 'object')
    return false
  const d = db as Record<string, unknown>
  if (!d.entries || typeof d.entries !== 'object')
    return false
  // Validate each entry has weight (number) and lastVisited (number)
  for (const [key, value] of Object.entries(d.entries)) {
    if (typeof key !== 'string')
      return false
    if (!value || typeof value !== 'object')
      return false
    const entry = value as Record<string, unknown>
    if (typeof entry.weight !== 'number' || typeof entry.lastVisited !== 'number')
      return false
  }
  return true
}

function load(): Database {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8')
      const parsed = JSON.parse(raw)
      if (validate(parsed)) {
        // One-off upgrade of databases written with Windows separators
        if (process.platform === 'win32' && migrateSeparators(parsed))
          save(parsed)
        return parsed
      }
    }
  }
  catch {
    // Corrupted db, start fresh
  }
  return { entries: {} }
}

/**
 * Atomic write: write to temp file then rename.
 * Prevents corruption from concurrent writes.
 */
function save(db: Database): void {
  const dir = path.dirname(DB_PATH)
  if (!fs.existsSync(dir))
    fs.mkdirSync(dir, { recursive: true })

  fs.writeFileSync(DB_TMP_PATH, JSON.stringify(db, null, 2), 'utf-8')

  // Windows can reject the rename while Defender/indexer holds the target open;
  // retry briefly instead of losing the update (#49).
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(DB_TMP_PATH, DB_PATH)
      return
    }
    catch (error) {
      if (attempt >= 4)
        throw error

      sleep(25)
    }
  }
}

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/**
 * Serialise read-modify-write across processes.
 *
 * Every shell prompt may start its own `ninesh jump --add`, so concurrent writes
 * are the normal case, not an edge case. A lock file plus retries keeps the
 * counter from losing updates (#49).
 */
function withLock<T>(fn: () => T): T {
  const lockPath = `${DB_PATH}.lock`

  for (let attempt = 0; attempt < 25; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx')

      try {
        return fn()
      }
      finally {
        fs.closeSync(fd)
        try {
          fs.unlinkSync(lockPath)
        }
        catch {
          // already gone
        }
      }
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
        throw error

      sleep(20)
    }
  }

  throw new Error(`could not acquire ${lockPath}`)
}

export function add(dirPath: string): void {
  const normalized = toDbKey(dirPath)

  // Skip paths that are not useful for directory jumping
  if (shouldExclude(normalized))
    return

  const db = load()

  if (!db.entries[normalized])
    db.entries[normalized] = { weight: 1, lastVisited: Date.now() }
  else
    db.entries[normalized].weight += 1

  db.entries[normalized].lastVisited = Date.now()

  // Decay if total weight exceeds threshold
  const total = Object.values(db.entries).reduce((sum, e) => sum + e.weight, 0)
  if (total > MAX_TOTAL_WEIGHT) {
    for (const key of Object.keys(db.entries))
      db.entries[key].weight = Math.max(1, Math.floor(db.entries[key].weight * DECAY_FACTOR))
  }

  try {
    withLock(() => save(db))
  }
  catch {
    // A prompt hook must never surface a write failure; losing one increment
    // is acceptable, breaking the user's shell is not (#49).
  }
}

export function query(): Database {
  return load()
}

export function purge(): number {
  const db = load()
  let removed = 0

  for (const dirPath of Object.keys(db.entries)) {
    if (!fs.existsSync(dirPath)) {
      delete db.entries[dirPath]
      removed++
    }
  }

  if (removed > 0)
    save(db)

  return removed
}

export function decay(): void {
  const db = load()
  for (const key of Object.keys(db.entries))
    db.entries[key].weight = Math.max(1, Math.floor(db.entries[key].weight * DECAY_FACTOR))
  save(db)
}
