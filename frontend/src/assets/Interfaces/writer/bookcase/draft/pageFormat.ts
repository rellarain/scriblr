import type { OutlineNode, PreviewFormat, ProjectSettings } from '../../../../../api/types'
import { DEFAULT_PREVIEW_FORMAT } from '../../previewFormat'

// How a text is laid out while it is written and read: as its book says, else as the project does, else as a plain manuscript page, each paragraph indented.
export const PLAIN_FORMAT: PreviewFormat = { ...DEFAULT_PREVIEW_FORMAT, textAlign: 'left', paragraphIndentSpaces: 6 }
export const pageFormat = (settings: Pick<ProjectSettings, 'draftFormat'> | undefined, book: OutlineNode | undefined): PreviewFormat =>
  ({ ...PLAIN_FORMAT, ...(settings?.draftFormat ?? {}), ...(book?.previewFormat ?? {}) })
