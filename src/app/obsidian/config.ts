import path from 'node:path'

export interface ObsidianTarget {
  target: string
  template?: string
}

export type ObsidianConfig = Record<'daily' | 'saturday' | 'sunday' | 'weekly' | 'empty' | 'task', ObsidianTarget>

/**
 * Default vault layout shipped with `ninesh obsidian`.
 *
 * Kept as a plain function because the paths are the one thing that goes wrong
 * here: they used to be built with `${home}/Documents/...`, which produces
 * `C:\Users\me/Documents/...` on Windows (harmless for Win32, ugly in logs and
 * in the generated config), and the target directory was never created before
 * the note was written (#24).
 */
export function buildDefaultConfig(
  home: string,
  vault = path.join(home, 'Documents', 'Code', 'github.com', 'ajiu9', 'Notes'),
): ObsidianConfig {
  const dailyTemplate = path.join(vault, 'Extras', 'Templates', 'Calendar模板', 'Daily notes模板.md')
  const weeklyTemplate = path.join(vault, 'Extras', 'Templates', 'Calendar模板', 'Weekly notes模版.md')
  const dailyTarget = path.join(vault, 'Calendar', 'Daily notes')
  const weeklyTarget = path.join(vault, 'Calendar', 'Weekly')
  const inbox = path.join(vault, '0-Inbox')

  return {
    daily: { template: dailyTemplate, target: dailyTarget },
    saturday: { template: dailyTemplate, target: dailyTarget },
    sunday: { template: dailyTemplate, target: dailyTarget },
    weekly: { template: weeklyTemplate, target: weeklyTarget },
    empty: { target: inbox },
    task: { target: inbox },
  }
}

/** Absolute path of the note this run writes. */
export function notePath(targetDir: string, fileName: string): string {
  return path.join(targetDir, `${fileName}.md`)
}
