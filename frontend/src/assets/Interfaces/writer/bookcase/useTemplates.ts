import { useEffect, useState } from 'react'
import { deleteTemplate, getTemplates, saveTemplate, updateTemplate, type TemplatePart, type TemplateSummary } from '../../../../api/templatesApi'

// The project templates, as the writer's settings change them and the new project's row offers them.
export interface TemplatesTool {
  list: TemplateSummary[]
  error: string | null
  save: (projectId: string, name: string, parts: TemplatePart[]) => Promise<boolean>
  update: (id: string, patch: { name?: string; parts?: TemplatePart[]; projectId?: string }) => Promise<boolean>
  remove: (id: string) => Promise<boolean>
}

export function useTemplates(): TemplatesTool {
  const [list, setList] = useState<TemplateSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    getTemplates().then(next => { if (live) setList(Array.isArray(next) ? next : []) }, () => {})
    return () => { live = false }
  }, [])
  const run = async (what: () => Promise<(now: TemplateSummary[]) => TemplateSummary[]>, fallback: string) => {
    try {
      const change = await what()
      setList(change)
      setError(null)
      return true
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : fallback)
      return false
    }
  }
  return {
    list, error,
    save: (projectId, name, parts) => run(async () => { const made = await saveTemplate(projectId, name, parts); return now => [made, ...now] }, 'The template could not be saved.'),
    update: (id, patch) => run(async () => { const next = await updateTemplate(id, patch); return now => now.map(t => (t.id === id ? next : t)) }, 'The template could not be changed.'),
    remove: id => run(async () => { await deleteTemplate(id); return now => now.filter(t => t.id !== id) }, 'The template could not be deleted.'),
  }
}
