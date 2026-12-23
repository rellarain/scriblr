import { api } from './client'
import type { MapCreate, MapDoc, MapLevel, MapOutlines, MapPlace, MapSummary, PlotNode } from './types'

// The project's maps. The list has no cells; a map is read whole when it is opened and replaced whole when it is saved.
const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/maps`

export function listMaps(projectId: string): Promise<MapSummary[]> {
  return api.get<MapSummary[]>(base(projectId))
}

export function createMap(projectId: string, body: MapCreate): Promise<MapDoc> {
  return api.post<MapDoc>(base(projectId), body)
}

export function getMap(projectId: string, mapId: string): Promise<MapDoc> {
  return api.get<MapDoc>(`${base(projectId)}/${encodeURIComponent(mapId)}`)
}

export function putMap(projectId: string, doc: MapDoc): Promise<MapDoc> {
  return api.put<MapDoc>(`${base(projectId)}/${encodeURIComponent(doc.id)}`, doc)
}

// Deleting a map moves the maps inside it up to its parent.
export function deleteMap(projectId: string, mapId: string): Promise<void> {
  return api.delete<void>(`${base(projectId)}/${encodeURIComponent(mapId)}`)
}

// Every place (named symbol) of every map, with the maps it is inside: the choices for a scene's location.
export function listPlaces(projectId: string): Promise<MapPlace[]> {
  return api.get<MapPlace[]>(`${base(projectId)}/places/all`)
}

// Every map (not versions, nor floors) at a glance, with the outlines of the places on it (ST4): the Setting tree's thumbnails, and places inside places.
export function listOutlines(projectId: string): Promise<MapOutlines[]> {
  return api.get<MapOutlines[]>(`${base(projectId)}/outlines/all`)
}

// A shape drawn on a map made a place (ST4b): a map for it inside this one, the shape its outline, the place in the Setting tree under this map's.
// The place comes back as the plot holds it now.
export interface MadePlace { placeId: string; mapId: string; place: PlotNode }
export function makePlaceOfShape(projectId: string, mapId: string, shapeId: string, body: { title?: string; level?: MapLevel }): Promise<MadePlace> {
  return api.post<MadePlace>(`${base(projectId)}/${encodeURIComponent(mapId)}/shapes/${encodeURIComponent(shapeId)}/place`, body)
}

// A version of a map as it is now, to change for a later point of the story (`appliesFrom` is an outline chapter or scene).
export function createMapVersion(projectId: string, mapId: string, body: { title?: string; appliesFrom?: string | null }): Promise<MapDoc> {
  return api.post<MapDoc>(`${base(projectId)}/${encodeURIComponent(mapId)}/versions`, body)
}
