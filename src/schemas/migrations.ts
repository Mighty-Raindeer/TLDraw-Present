import { PRESENTATION_FORMAT_VERSION } from './presentation'
import { exportedFileSchema, type ExportedFile } from './validation'

/**
 * Migration pipeline for imported files.
 *
 * Each migration upgrades `formatVersion` N to N + 1 on the raw (unvalidated)
 * JSON. After all applicable migrations run, the result is validated against
 * the current schema.
 */
type RawFile = Record<string, unknown>

const migrations: Record<number, (data: RawFile) => RawFile> = {
  // 0 -> 1: version 0 was the pre-release format without an explicit
  // formatVersion / presentation.version. Stamp both.
  0: (data) => {
    const presentation = (data.presentation ?? {}) as RawFile
    return {
      ...data,
      formatVersion: 1,
      presentation: { ...presentation, version: 1 },
    }
  },
}

export class ImportError extends Error {}

export function migrateExportedFile(data: unknown): ExportedFile {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new ImportError('Imported file is not a JSON object')
  }
  let raw = data as RawFile
  let version = typeof raw.formatVersion === 'number' ? raw.formatVersion : 0

  if (version > PRESENTATION_FORMAT_VERSION) {
    throw new ImportError(
      `File format version ${version} is newer than this app supports (${PRESENTATION_FORMAT_VERSION}). Update the app to import it.`
    )
  }

  while (version < PRESENTATION_FORMAT_VERSION) {
    const migrate = migrations[version]
    if (!migrate) {
      throw new ImportError(`No migration available from format version ${version}`)
    }
    raw = migrate(raw)
    version = typeof raw.formatVersion === 'number' ? raw.formatVersion : version + 1
  }

  const result = exportedFileSchema.safeParse(raw)
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ')
    throw new ImportError(`Invalid presentation file: ${issues}`)
  }
  return result.data
}
