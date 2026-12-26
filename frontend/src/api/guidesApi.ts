import { api } from './client'
import type { Guide, GuideBeat } from '../lib/desk/guides'

// Structure guides that are not built in (backend api/guides.py; the Writer as a desk, D11): the writer's own, and the admin's. A guide as the
// server keeps it has no `source`: where it came from is which list it is in.
export type KeptGuide = Omit<Guide, 'source'> & { beats: GuideBeat[] }
export interface AdminGuide extends KeptGuide { published: boolean }
export interface OfferedGuides { writer: KeptGuide[]; admin: KeptGuide[] }

export const getGuides = () => api.get<OfferedGuides>('/guides')
export const putWriterGuides = (guides: KeptGuide[]) => api.put<OfferedGuides>('/guides/writer', { guides })
export const getAdminGuides = () => api.get<AdminGuide[]>('/guides/admin')
export const putAdminGuides = (guides: AdminGuide[]) => api.put<AdminGuide[]>('/guides/admin', { guides })
