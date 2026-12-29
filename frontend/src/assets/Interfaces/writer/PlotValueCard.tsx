import type { DragEvent, ReactNode } from 'react'
import type { PlotNode } from '../../../api/types'
import { GripIcon, LockIcon } from '../../icons'
import { BODY_MAX, TITLE_MAX, valueHeader } from './plotFields'
import { valueLook } from './plotCardColors'
import { placedCount } from './plotPlacement'
import { nodeLabel } from './plotTree'
import { AutoTextarea, DeleteControl } from './shared'
import { PlotValueHead, PlotValuePlace, placeText } from './PlotValueHead'
import type { WriterWorkspace } from './useWriterWorkspace'
import { TimePicker } from './TimePicker'
import { formatMoment } from '../../../lib/calendar'
import { hasTime } from './timeSystem'
import { PointBand, PointSheet } from './characters/sheet/PointSheet'

// One value of a field, as a plotpoint card: a plain box with rounded corners, headed by two lines (PlotValueHead.tsx: the category, subcategory and
// cluster at the top right, then the plotline, fieldset and field), then the title and the description, which is always there and grows with its
// text (a reference shows its original's description and takes one of the plotline's own under it), a counter (x3) once it is placed, and one icon
// on the right:
//   own value, not placed      delete
//   reference                  a lock (it is deleted where it was defined)
//   own value, placed          a lock (take its placements away first: on the plot's chapter panel, or in the outline)
// The card stays in its field however often it is placed, and always has a grip that drags it onto another chapter (a new placement; one
// it is already on is left as it is) or, while it is not placed, for an own value, into another of the plotline's own fields.
export function PlotValueCard({ w, point, fieldName, drag, dragging, autoFocus, assign }: {
  w: WriterWorkspace
  point: PlotNode
  fieldName: string
  drag?: { onDragStart: (e: DragEvent) => void; onDragEnd: () => void }
  dragging?: boolean
  autoFocus?: boolean
  // The square that assigns it stands for the counter, with where it is under its words; the grip only moves it between fields.
  assign?: { square: ReactNode; where: string }
}) {
  const outlineById = new Map(w.outlineNodes.map(n => [n.id, n]))
  const placed = placedCount(point, outlineById)
  const isRef = Boolean(point.refId)
  const original = point.refId ? w.plotNodeById.get(point.refId) : undefined
  const definedOn = original?.parentId ? w.plotNodeById.get(original.parentId) : undefined
  const head = valueHeader(point, w.plotNodeById)
  const highlighted = w.highlightedPointId === point.id
  // (R3) A plotpoint of a character's sheet: one written from the look is read, not typed (the look is changed in the character's editor).
  const made = !isRef && !!point.trait?.made

  // A new value left without a title is discarded when focus leaves the card.
  function onBlur(e: React.FocusEvent<HTMLDivElement>) {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    if (!isRef && placed === 0 && point.title.trim() === '' && point.body.trim() === '') w.removePlotValue(point.id)
  }
  const description = (
    <AutoTextarea
      className="wrPointBody" keyField rows={1} value={point.body} placeholder="Description" maxLength={BODY_MAX}
      aria-label={`${fieldName} value description`}
      onChange={next => w.updatePlotValue(point.id, { body: next })}
    />
  )

  const icon = (() => {
    if (isRef) {
      return (
        <span className="wrPlotValueLock" title={`Defined on ${definedOn ? nodeLabel(definedOn) : 'its category'}. Delete it there.`}>
          <LockIcon size={14} />
        </span>
      )
    }
    if (made) return null
    if (placed === 0) return <DeleteControl tone="dark" message="Delete value?" onConfirm={() => w.removePlotValue(point.id)} />
    return (
      <span className="wrPlotValueLock" title={`Placed ${placed === 1 ? 'once' : `${placed} times`}. Take its placements away to delete it.`}>
        <LockIcon size={14} />
      </span>
    )
  })()

  return (
    <div
      className={`wrPlotValue${placed === 0 ? '' : ' wrPlotValue--assigned'}${dragging ? ' wrPlotValue--dragging' : ''}${highlighted ? ' wrPlotValue--highlight' : ''}${placeText(head) === '' ? ' wrPlotValue--noPlace' : ''}${point.trait ? ' wrPlotValue--sheet' : ''}`}
      data-knode={point.id} data-point={point.id} style={valueLook(point, w.plotNodeById, w.projectHue)} onBlur={onBlur}
    >
      <PlotValuePlace head={head} className="wrPlotValuePlace" />
      {drag && (!assign || (!isRef && placed === 0)) && (
        <span
          className="wrGrip wrPlotValueGrip" draggable {...drag} aria-label="Drag plotpoint"
          title={assign ? 'Drag into another of this plotline\'s fields' : isRef || placed > 0 ? 'Drag onto a chapter' : 'Drag onto a chapter, or into another of this plotline\'s fields'}
        >
          <GripIcon size={14} />
        </span>
      )}
      <div className="wrPlotValueBody">
        <PlotValueHead head={head} fallbackField={fieldName} />
        {isRef ? (
          <>
            <div className="wrPlotValueTitle">{original?.title || 'Untitled'}</div>
            {(original?.body ?? '').trim() !== '' && <div className="wrPlotValueText">{original?.body}</div>}
            {description}
          </>
        ) : made ? (
          <>
            <div className="wrPlotValueTitle">{point.title}</div>
            {point.body.trim() !== '' && <div className="wrPlotValueText">{point.body}</div>}
          </>
        ) : (
          <>
            <input
              className="wrPointTitle" data-kf="" value={point.title} placeholder="Title" maxLength={TITLE_MAX} autoFocus={autoFocus}
              aria-label={`${fieldName} value title`}
              onChange={e => {
                // A description never stands without a title.
                if (e.target.value.trim() === '' && point.body.trim() !== '') return
                w.updatePlotValue(point.id, { title: e.target.value })
              }}
            />
            {description}
          </>
        )}
        {isRef
          ? hasTime(original?.time) && <div className="wrPlotValueWhere">{formatMoment(w.activeProject?.settings.timeSystems ?? [], original?.time)}</div>
          : point.fieldId?.startsWith('scrap-') ? null
          : <TimePicker className="wrPlotValueTime" systems={w.activeProject?.settings.timeSystems ?? []} value={point.time} label={`Time of ${point.title.trim() || 'the plotpoint'}`} placeholder="+ Time" onChange={time => w.setPlotTime(point.id, { time })} />}
        {assign && <div className="wrPlotValueWhere">{assign.where}</div>}
        {!isRef && point.trait && <PointSheet w={w} point={point} outlineById={outlineById} />}
      </div>
      {assign?.square}
      {!assign && placed > 0 && <span className="wrCount" title={`Placed ${placed === 1 ? 'once' : `${placed} times`}`} aria-label={`Placed ${placed === 1 ? 'once' : `${placed} times`}`}>×{placed}</span>}
      <div className="wrPlotValueIcon">{icon}</div>
      {!isRef && point.trait && <PointBand point={point} outlineById={outlineById} />}
    </div>
  )
}

export default PlotValueCard
