import { useDeferredValue, useId, useMemo, useState } from 'react'
import {
  CREATOR_LIMBS, CREATOR_LIMB_ENDS, CREATOR_LIMB_PLACES,
  type CharacterDoc, type CharacterLibrary, type CreatorBodySliders, type CreatorCategory, type CreatorLimbCloth, type CreatorLimbDevice, type CreatorLimbEnd, type CreatorLimbId,
  type CreatorLimbPlace, type CreatorLook, type CreatorLookEmotion, type CreatorLookLimb, type CreatorPart, type CreatorSits, type CreatorSlot, type CreatorStature, type OutlineNode,
} from '../../../../api/types'
import { ChevronDownIcon, ChevronRightIcon, CopyIcon, DiceIcon } from '../../../icons'
import { Inventory } from '../items/Inventory'
import { wornAt, type Worn } from '../items/itemModel'
import { useItemWorld } from '../items/useItemWorld'
import { useStoredState } from '../storage'
import { Colour, Slider } from './CharFields'
import { CreatorArt } from './creator/CreatorArt'
import { AGES, cmOf, grownAt, heightRange, weightOf } from './creator/figure'
import {
  CLOTH_NAMES, DEVICE_NAMES, END_NAMES, LIMB_DEVICES, LIMB_NAMES, LIMB_SWATCHES, PLACE_NAMES, chainOf, deviceColour, hasLimbs, limbIn, limbText, withLimb,
} from './creator/limbEnds'
import { describeLook } from './creator/words'
import { useCharacterLibrary } from './creator/libraryStore'
import {
  BODY_GROUPS, BODY_PRESETS, DEFAULT_TILE, MULTI, OPTIONAL, PREGNANCY, SITS, STATURES, TILES, WIDTH_NAMES, ageText, bodyOf, chestText, choose, chosenIn, clothesSwatches,
  heightText, legsText, muscleText, naturalLips, partsIn, pregnancyOf, presetOf, rollLook, setColour, setPartColour, sitsOf, sitsShows, slotColour, statureId, swatchesOf,
  weightText, widthWord, withAge, withPreset, withStature, withWorn,
} from './creator/look'
import { AREA_NAMES, LEVELS, areasOf, emotionOf, isPlain, offeredAt, stancesOf, withEmotion, wordOf } from './creator/emotions'
import { renderLook, type Box, type CreatorCrop } from './creator/render'
import { bodyTileLook, limbBox, limbClothLook, tileCropOf, tileLook } from './creator/tiles'
import { PortraitCard, roleAge } from './PortraitCard'
import { lookAtPoint, withLookAt, type StoryPoint } from './story'
import { PointSelect } from '../PointSelect'

// Project > Characters > Look: the character creator (C3). Beside the cast, the stage: the point of the story the look is at (from the start, or a chapter or scene),
// the whole figure as the look draws it, the portrait cropped from it on the character's tile, their inventory then (from the Items library; a list, not drawn on the
// figure) and the look in words. Beside it the creator: five tabs (Body, Face, Hair and colours, Clothes and accessories, Pose and emotion) of picture tiles, colour
// swatches and a few sliders. The dice rolls a face, hair, colours and clothes, and leaves the body as the writer set it. Each tile is the character with that choice, cropped to where it is. At a point, a change keeps the look from that point on (the state there holds it, or a
// new one); Capture keeps the look shown there without a change, and Forget lets the earlier look hold again. A character whose look has not been made yet starts from
// the look their portrait becomes, and the first change makes it theirs. Every change is one step of the character's undo (a slider or a colour moved several times in
// a row is one step).

type Tab = 'body' | 'face' | 'hair' | 'clothes' | 'pose'
export const LOOK_TAB_KEY = 'scriblr.writer.characters.lookTab'
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'body', label: 'Body' }, { id: 'face', label: 'Face' }, { id: 'hair', label: 'Hair and colours' }, { id: 'clothes', label: 'Clothes and accessories' },
  { id: 'pose', label: 'Pose and emotion' },
]
const FACE_ROWS: Array<{ category: CreatorCategory; title: string; crop: CreatorCrop; note?: string }> = [
  { category: 'head', title: 'Face shape', crop: 'head' },
  { category: 'eyes', title: 'Eyes', crop: 'eyes' },
  { category: 'brows', title: 'Brows', crop: 'brows' },
  { category: 'nose', title: 'Nose', crop: 'nose' },
  { category: 'mouth', title: 'Mouth', crop: 'mouth' },
  { category: 'ears', title: 'Ears', crop: 'ears', note: 'Shown with the hair cut short' },
  { category: 'marks', title: 'Marks', crop: 'face', note: 'Pick several' },
]
const CLOTHES_ROWS: Array<{ category: CreatorCategory; title: string; crop: CreatorCrop; note?: string }> = [
  { category: 'top', title: 'Tops', crop: 'torso' },
  { category: 'bottom', title: 'Bottoms', crop: 'legs' },
  { category: 'dress', title: 'Dresses', crop: 'long', note: 'Instead of a top and bottoms' },
  { category: 'outer', title: 'Outer', crop: 'long' },
  { category: 'shoes', title: 'Shoes', crop: 'feet' },
  { category: 'accessory', title: 'Accessories', crop: 'torso', note: 'Pick several' },
]
const GARMENTS: CreatorCategory[] = ['top', 'bottom', 'dress', 'outer', 'shoes', 'accessory']
const CATEGORY_NAMES: Partial<Record<CreatorCategory, string>> = { top: 'Top', bottom: 'Bottoms', dress: 'Dress', outer: 'Outer layer', shoes: 'Shoes', accessory: 'Accessory' }

// Change the open character's look: `change` gets the look as it is now (the character's, or the one their portrait becomes) and gives the new one.
type Change = (change: (look: CreatorLook) => CreatorLook, group?: string) => void

export function CreatorSection({ projectId, doc, edit, outline, points, at: wanted, onAt }: {
  projectId: string
  doc: CharacterDoc
  edit: (change: (d: CharacterDoc) => CharacterDoc, group?: string) => void
  outline: OutlineNode[]
  points: StoryPoint[]
  // The point of the story the look is at (empty: from the start), kept by the console so the Story can open a state's look here.
  at: string
  onAt: (pointId: string) => void
}) {
  const library = useCharacterLibrary()
  const at = points.some(p => p.id === wanted) ? wanted : ''
  const shown = useMemo(() => lookAtPoint(doc, points, at), [doc, points, at])
  const look = shown.look
  // The items worn as parts of the look (the satchel is the shoulder bag): drawn while they have them at this point, not while they do not.
  const world = useItemWorld(projectId, outline)
  const worn = useMemo(() => wornAt(world.items, `char:${doc.id}`, points, at), [world.items, doc.id, points, at])
  const ownHere = !!at && shown.from?.at === at
  // The tab is kept for the writer (R0 FX2): the next character's Look opens on the same part.
  const [keptTab, setTab] = useStoredState<Tab>(LOOK_TAB_KEY, 'body')
  const tab: Tab = TABS.some(t => t.id === keptTab) ? keptTab : 'body'
  const [copied, setCopied] = useState(false)
  const uid = useId().replace(/[^A-Za-z0-9]/g, '')
  const change: Change = (f, group) => edit(d => withLookAt(d, points, at, f), group)
  const pointName = (id: string) => points.find(p => p.id === id)?.label ?? ''

  if (!library) return <p className="charNote" role="status">Loading the character creator…</p>
  // The look as it is drawn here: with the worn items on, and those they do not have off.
  const drawn = withWorn(library, look, worn)
  const words = describeLook(library, drawn, doc.name)
  const status = !at
    ? 'Their look from the start. Pick a chapter or scene to see or change how they look there.'
    : ownHere ? 'The look kept at this point: it holds until the next look.'
      : shown.from ? `The look from ${pointName(shown.from.at)}. A change here keeps it from this point on.` : 'Their look from the start. A change here keeps it from this point on.'
  const copy = () => {
    setCopied(false)
    void navigator.clipboard?.writeText(words.appearance).then(() => setCopied(true), () => undefined)
  }
  return (
    <div className="charCreator">
      <section className="charPanel charCreatorStage" aria-label="The look">
        <div className="charRow charCreatorBar">
          <label className="charField charCreatorAt">
            <span className="charLabel">Look at</span>
            <PointSelect className="charSelect" label="Look at" value={at} points={points} none="From the start" onChange={id => { setCopied(false); onAt(id) }} />
          </label>
          <button
            type="button" className="charIconBtn charDice" aria-label="Roll a new look" title="Roll a new look: a face, hair, colours and clothes at random (the body and the tile stay)"
            onClick={() => change(l => rollLook(library, l))}
          ><DiceIcon size={20} /></button>
        </div>
        <div className="charRow charCreatorPoint">
          <span className="charHint" role="status">{status}</span>
          {at && !ownHere && <button type="button" className="charChip" onClick={() => change(l => l)}>Capture this look</button>}
          {ownHere && shown.from && (
            <button type="button" className="charChip" onClick={() => edit(d => ({ ...d, states: d.states.map(s => (s.id === shown.from!.id ? { ...s, creatorLook: null, portrait: null } : s)) }))}>Forget this look</button>
          )}
        </div>
        <div className="charCreatorView">
          <div className="charCreatorFig"><CreatorArt library={library} look={drawn} crop="figure" label={`${doc.name}, the whole figure`} className="charCreatorFigArt" /></div>
          <div className="charCreatorSide">
            <PortraitCard portrait={doc.portrait} look={drawn} crop="card" name={doc.name} caption={roleAge(doc.profile)} label={`${doc.name}, portrait`} className="charPortraitCard charPortraitCard--big" />
            <p className="charHint">The portrait is cropped from the figure. The name and the role and age under it come from Profile.</p>
            <Inventory key={`${doc.id}:${at}`} projectId={projectId} characterId={doc.id} outline={outline} start={at || undefined} />
          </div>
        </div>
        <section className="charCreatorWords" aria-label="Description">
          <h4 className="charCreatorSecT">
            <span>{at ? `Description at ${points.find(p => p.id === at)?.title ?? ''}` : 'Description'}</span>
            {copied && <span className="charHint" role="status">Copied</span>}
            <button type="button" className="charIconBtn" aria-label="Copy the description" title="Copy the description (a first draft in words; Appearance keeps the author's own)" onClick={copy}><CopyIcon size={16} /></button>
          </h4>
          <p className="charCreatorQuote">{words.appearance}</p>
        </section>
      </section>
      <section className="charPanel charCreatorPanel" aria-label="Creator">
        <div className="charCreatorTabs" role="tablist" aria-label="What to change">
          {TABS.map(t => (
            <button
              key={t.id} type="button" role="tab" id={`${uid}t${t.id}`} aria-selected={tab === t.id} aria-controls={`${uid}p${t.id}`} className="charCreatorTab"
              tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}
              onKeyDown={e => {
                const i = TABS.findIndex(x => x.id === tab)
                const next = e.key === 'ArrowRight' ? TABS[(i + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(i + TABS.length - 1) % TABS.length] : null
                if (next) { e.preventDefault(); setTab(next.id); document.getElementById(`${uid}t${next.id}`)?.focus() }
              }}
            >{t.label}</button>
          ))}
        </div>
        <div className="charCreatorScroll" role="tabpanel" id={`${uid}p${tab}`} aria-labelledby={`${uid}t${tab}`}>
          {tab === 'body' && <BodyTab library={library} look={look} change={change} />}
          {tab === 'face' && <FaceTab library={library} look={look} change={change} />}
          {tab === 'hair' && <HairTab library={library} look={look} change={change} />}
          {tab === 'clothes' && <ClothesTab library={library} look={look} change={change} ties={worn} />}
          {tab === 'pose' && <PoseTab library={library} look={look} change={change} />}
        </div>
      </section>
    </div>
  )
}

interface TabProps { library: CharacterLibrary; look: CreatorLook; change: Change }

// A section of a tab: a title, a note beside it, and its tiles or fields.
function Sec({ title, note, children, tools }: { title: string; note?: string; children: React.ReactNode; tools?: React.ReactNode }) {
  return (
    <section className="charCreatorSec" aria-label={title}>
      <h4 className="charCreatorSecT"><span>{title}</span>{note && <span className="charHint">{note}</span>}{tools}</h4>
      {children}
    </section>
  )
}

// Picture tiles: the character with each choice (and none, where a category may be none), the chosen ones pressed.
function Tiles({ library, look, category, crop, onPick, none = OPTIONAL.includes(category), wide = false, variant, cropFor }: {
  library: CharacterLibrary; look: CreatorLook; category: CreatorCategory; crop: CreatorCrop; onPick: (id: string | null) => void; none?: boolean; wide?: boolean
  // The crop of one part's tile, where the parts of a category are in different places (glasses on the face, a belt at the waist).
  cropFor?: (part: CreatorPart) => CreatorCrop
  // The look a tile shows for a part (else the look with it chosen).
  variant?: (look: CreatorLook, id: string) => CreatorLook
}) {
  const chosen = chosenIn(library, look, category)
  const parts = partsIn(library, category)
  const multi = MULTI.includes(category)
  const base = tileLook(library, look, crop)
  const tile = look.tile || DEFAULT_TILE
  const tiles = useMemo(
    () => parts.map(p => {
      const at = cropFor?.(p) ?? crop
      const b = at === crop ? base : tileLook(library, look, at)
      return { part: p, crop: at, look: variant ? variant(b, p.id) : multi ? choose({ ...b, parts: { ...b.parts, [category]: [] } }, category, p.id) : choose(b, category, p.id) }
    }),
    // The tiles are made again when the look changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [library, look, category, crop],
  )
  const noneLook = useMemo(() => choose(base, category, null), [base, category])
  return (
    <div className={wide ? 'charTiles charTiles--wide' : 'charTiles'} role="group" aria-label={`${category} choices`}>
      {none && (
        <button type="button" className="charTile" aria-pressed={chosen.length === 0} onClick={() => onPick(null)}>
          <CreatorArt library={library} look={noneLook} crop={crop} label="" className="charTilePic" tile={tile} />
          <span className="charTileCap">None</span>
        </button>
      )}
      {tiles.map(({ part, look: l, crop: at }) => (
        <button key={part.id} type="button" className="charTile" aria-pressed={chosen.includes(part.id)} onClick={() => onPick(part.id)}>
          <CreatorArt library={library} look={l} crop={at} label="" className="charTilePic" tile={tile} />
          <span className="charTileCap">{part.name}</span>
        </button>
      ))}
    </div>
  )
}

// ---- Body (FG6): a body to start from, the size (height, weight, muscle, age), where the weight sits, the frame, the chest, a pregnancy and the stature, with
// the limbs that end in a fold of their own (FG7) and the legs and the other widths under More. The small pictures are the character standing in close clothes, the bodies of a row at their true heights. ----
export const BODY_MORE_KEY = 'scriblr.writer.characters.bodyMore'
const FRAME = ['shoulders', 'hips'] as const
const MORE_WIDTHS = ['neck', 'waist', 'thighs', 'calves'] as const
const GROWN_ONLY = 'For a grown body: a young adult or older.'

interface BodyChoice { id: string; name: string; look: CreatorLook }
// Pictures of the body to pick from: the character with each choice, standing on one floor in a picture `stand` centimetres tall (the tallest of the row fills its
// picture). `off`: nothing to pick on this body (the pictures are greyed, and a line under them says why). `box`: the pictures are of that box of the figure
// instead (one limb, FG7).
function BodyTiles({ library, label, tile, options, chosen, onPick, stand, box, off = false }: {
  library: CharacterLibrary; label: string; tile: string; options: BodyChoice[]; chosen: string | null; onPick: (id: string) => void; stand?: number; box?: Box; off?: boolean
}) {
  return (
    <div className="charTiles charTiles--tall" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.id} type="button" className="charTile" aria-pressed={chosen === o.id} disabled={off} onClick={() => onPick(o.id)}>
          <CreatorArt library={library} look={o.look} stand={box ? undefined : stand} box={box} label="" className="charTilePic charTilePic--tall" style={{ background: tile }} />
          <span className="charTileCap">{o.name}</span>
        </button>
      ))}
    </div>
  )
}
const tallest = (options: BodyChoice[]): number => Math.max(...options.map(o => cmOf(bodyOf(o.look))))

// ---- Body > Limbs (FG7): a limb that ends, picked by picture. Which limb (the character's own left and right), where it ends (whole, or one of five
// places), what is in its place (nothing first), and then, with nothing in its place, what its sleeve or its trouser leg does and its end, or, with a device,
// the device's colour. A fold, closed until opened and kept for the writer; it is open by itself on a character with a limb that ends. ----
export const BODY_LIMBS_KEY = 'scriblr.writer.characters.bodyLimbs'
const CLOTH_ORDER: CreatorLimbCloth[] = ['short', 'pinned', 'knotted', 'hanging']

function LimbsFold({ library, look, later, change }: TabProps & { later: CreatorLook }) {
  const b = bodyOf(look)
  const tile = look.tile || DEFAULT_TILE
  const [kept, setKept] = useStoredState<boolean>(BODY_LIMBS_KEY, false)
  // (This visit's own choice: a character with a limb that ends opens the fold, and the writer can still close it.)
  const [shut, setShut] = useState<boolean | null>(null)
  const open = shut === null ? kept || hasLimbs(b) : !shut
  const [picked, setPicked] = useState<CreatorLimbId>(() => CREATOR_LIMBS.find(id => limbIn(b, id)) ?? 'armR')
  const chain = chainOf(picked), limb = limbIn(b, picked), name = LIMB_NAMES[picked].toLowerCase()
  const none = (limb?.device ?? 'none') === 'none'
  const set = (next: CreatorLookLimb | null, group?: string) => change(l => ({ ...l, body: withLimb(bodyOf(l), picked, next) }), group)
  const patchLimb = (p: Partial<CreatorLookLimb>, group?: string) => { if (limb) set({ ...limb, ...p }, group) }
  const pics = useMemo(() => {
    if (!open) return null
    const base = bodyTileLook(library, later), body = bodyOf(base), now = limbIn(body, picked)
    const withIt = (next: CreatorLookLimb | null): CreatorLook => ({ ...base, body: withLimb(body, picked, next) })
    const bare = (now?.device ?? 'none') === 'none'
    return {
      box: limbBox(renderLook(library, base), picked),
      ends: [{ id: 'whole', name: 'Whole', look: withIt(null) }, ...CREATOR_LIMB_PLACES.map(at => ({ id: at as string, name: PLACE_NAMES[chain][at], look: withIt({ ...(now ?? {}), at }) }))],
      devices: now ? LIMB_DEVICES[chain].map(device => ({ id: device as string, name: DEVICE_NAMES[chain][device] ?? device, look: withIt({ ...now, device }) })) : [],
      cloths: now && bare ? CLOTH_ORDER.map(cloth => ({ id: cloth as string, name: CLOTH_NAMES[cloth], look: limbClothLook(library, withIt({ ...now, cloth }), picked) })) : [],
      tips: now && bare ? CREATOR_LIMB_ENDS.map(end => ({ id: end as string, name: END_NAMES[end], look: withIt({ ...now, end }) })) : [],
    }
  }, [library, later, picked, chain, open])
  const count = CREATOR_LIMBS.filter(id => limbIn(b, id)).length
  return (
    <section className="charCreatorSec" aria-label="Limbs">
      <h4 className="charCreatorSecT">
        <button type="button" className="charFold" aria-expanded={open} onClick={() => { setShut(open); setKept(!open) }}>
          {open ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}<span>Limbs</span>
        </button>
        {!open && count > 0 && <span className="charHint">{count === 1 ? 'One ends' : `${count} end`}</span>}
      </h4>
      {open && pics && (
        <>
          <div className="charRow" role="group" aria-label="Which limb">
            {CREATOR_LIMBS.map(id => (
              <button key={id} type="button" className="charChip" aria-pressed={id === picked} title={`${LIMB_NAMES[id]}: ${limbText(id, limbIn(b, id))}`} onClick={() => setPicked(id)}>
                {LIMB_NAMES[id]}{limbIn(b, id) && <span className="charLimbMark" aria-hidden="true" />}
              </button>
            ))}
          </div>
          <p className="charHint">Left and right are the character's own: their left is on the right of the picture.</p>
          <h5 className="charTilesHead">Where it ends</h5>
          <BodyTiles
            library={library} label={`Where the ${name} ends`} tile={tile} options={pics.ends} chosen={limb ? limb.at : 'whole'} box={pics.box}
            onPick={id => set(id === 'whole' ? null : { ...(limb ?? {}), at: id as CreatorLimbPlace })}
          />
          {limb && (
            <>
              <h5 className="charTilesHead">In its place</h5>
              <BodyTiles library={library} label={`In the ${name}'s place`} tile={tile} options={pics.devices} chosen={limb.device ?? 'none'} box={pics.box} onPick={id => patchLimb({ device: id as CreatorLimbDevice })} />
              {none ? (
                <>
                  <h5 className="charTilesHead">Its {chain === 'arm' ? 'sleeve' : 'trouser leg'}</h5>
                  <BodyTiles library={library} label={`The ${name}'s ${chain === 'arm' ? 'sleeve' : 'trouser leg'}`} tile={tile} options={pics.cloths} chosen={limb.cloth ?? 'short'} box={pics.box} onPick={id => patchLimb({ cloth: id as CreatorLimbCloth })} />
                  <p className="charHint">Shows on a {chain === 'arm' ? 'sleeve' : 'trouser leg'} that reaches past the limb's end.</p>
                  <h5 className="charTilesHead">Its end</h5>
                  <BodyTiles library={library} label={`The ${name}'s end`} tile={tile} options={pics.tips} chosen={limb.end ?? 'plain'} box={pics.box} onPick={id => patchLimb({ end: id as CreatorLimbEnd })} />
                </>
              ) : (
                <Colour
                  key={`${picked}:${limb.device}`} label={`Colour of the ${name}`} value={limb.colour ?? null} none="Its usual colour"
                  shown={deviceColour(limb.device ?? 'none', slotColour(library, look, 'skin'))} swatches={LIMB_SWATCHES}
                  onChange={v => patchLimb({ colour: v }, `creator.limb.${picked}`)}
                />
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}

function BodyTab({ library, look, change }: TabProps) {
  const b = bodyOf(look)
  const preset = presetOf(look)
  const tile = look.tile || DEFAULT_TILE
  const ageIndex = Math.max(0, AGES.findIndex(a => a.id === b.age))
  const tall = heightRange(b)
  const grown = grownAt(b.age), placed = sitsShows(b)
  const [more, setMore] = useStoredState<boolean>(BODY_MORE_KEY, false)
  const setBody = (patch: Partial<typeof b>, group?: string) => change(l => ({ ...l, body: { ...bodyOf(l), ...patch } }), group)
  const reset = (keys: readonly string[], what: string) => (
    <button
      type="button" className="charChip charCreatorReset" aria-label={`Reset ${what}`} title={`Reset ${what}`} disabled={keys.every(k => (b[k as 'neck'] ?? 1) === 1)}
      onClick={() => change(l => ({ ...l, body: { ...bodyOf(l), ...Object.fromEntries(keys.map(k => [k, 1])) } }))}
    >Reset</button>
  )
  const width = (k: typeof FRAME[number] | typeof MORE_WIDTHS[number]) => (
    <Slider key={k} label={WIDTH_NAMES[k]} value={b[k]} min={0.7} max={1.3} step={0.01} format={v => widthWord(k, v)} onChange={v => setBody({ [k]: v }, `creator.${k}`)} />
  )
  // The pictures follow the look a moment behind, so a slider stays quick under the hand.
  const later = useDeferredValue(look)
  const pics = useMemo(() => {
    const base = bodyTileLook(library, later), body = bodyOf(base)
    const withBody = (patch: Partial<CreatorBodySliders>): CreatorLook => ({ ...base, body: { ...body, ...patch } })
    return {
      starts: BODY_GROUPS.map(g => ({ ...g, options: g.bodies.map(id => ({ id, name: BODY_PRESETS.find(x => x.id === id)?.name ?? id, look: withPreset(base, id) })) })),
      sits: SITS.map(s => ({ id: s.id as string, name: s.name, look: withBody({ sits: s.id }) })),
      pregnancy: PREGNANCY.map((x, n) => ({ id: String(n), name: x.name, look: withBody({ pregnant: x.v }) })),
      statures: STATURES.map(s => ({ id: s.id as string, name: s.name, look: { ...base, body: withStature(body, s.id) } })),
    }
  }, [library, later])
  const startTall = tallest(pics.starts.flatMap(g => g.options))
  return (
    <>
      <Sec title="Start from" note="Sets the height, the weight, the frame and the chest">
        <div className="charBodyGroups" role="group" aria-label="Body to start from">
          {pics.starts.map(g => (
            <div key={g.id} className="charBodyGroup">
              <h5 className="charTilesHead">{g.name}</h5>
              <BodyTiles library={library} label={g.name} tile={tile} options={g.options} chosen={preset} stand={startTall} onPick={id => change(x => withPreset(x, id))} />
            </div>
          ))}
        </div>
        <p className="charHint">The small pictures on this tab are in close clothes, so the body shows. The figure beside them keeps their own clothes.</p>
      </Sec>
      <Sec title="Size">
        <Slider label="Height" value={Math.round(cmOf(b))} min={tall.min} max={tall.max} step={1} format={v => heightText({ ...b, cm: v })} onChange={v => setBody({ cm: v }, 'creator.height')} />
        <Slider label="Weight" value={weightOf(b)} min={-1} max={2} step={0.05} format={weightText} onChange={v => setBody({ weight: v }, 'creator.build')} />
        <Slider label="Muscle" value={b.muscle ?? 0} min={0} max={1} step={0.05} format={muscleText} onChange={v => setBody({ muscle: v }, 'creator.muscle')} />
        <Slider label="Age" value={ageIndex} min={0} max={AGES.length - 1} step={1} format={i => ageText(AGES[i]?.id ?? 'adult')} onChange={i => setBody(withAge(b, AGES[i]?.id ?? 'adult'), 'creator.age')} />
        <p className="charHint">A body's height is mostly in its legs, and its weight fills the face, the arms and the legs as well as the middle. Age moves from infant to elderly: a child has a child's own proportions, and an old body is shorter in the trunk and bent.</p>
      </Sec>
      <Sec title="Where the weight sits">
        <BodyTiles
          library={library} label="Where the weight sits" tile={tile} options={pics.sits} chosen={sitsOf(b)} stand={tallest(pics.sits)} off={!placed}
          onPick={id => setBody({ sits: id as CreatorSits })}
        />
        {!placed && <p className="charHint">Shows on a body that carries more than average weight.</p>}
      </Sec>
      <Sec title="Frame" tools={reset(FRAME, 'the frame')}>
        {FRAME.map(width)}
      </Sec>
      <Sec title="Breasts or pecs">
        <Slider label="Chest" value={b.chest} min={-1} max={1} step={0.05} format={chestText} onChange={v => setBody({ chest: v }, 'creator.chest')} />
      </Sec>
      <Sec title="Pregnancy">
        <BodyTiles
          library={library} label="Pregnancy" tile={tile} options={pics.pregnancy} chosen={String(pregnancyOf(b))} stand={tallest(pics.pregnancy)} off={!grown}
          onPick={id => setBody({ pregnant: PREGNANCY[Number(id)]?.v ?? 0 })}
        />
        {!grown && <p className="charHint">{GROWN_ONLY}</p>}
      </Sec>
      <Sec title="Stature">
        <BodyTiles
          library={library} label="Stature" tile={tile} options={pics.statures} chosen={statureId(b)} stand={tallest(pics.statures)} off={!grown}
          onPick={id => change(l => ({ ...l, body: withStature(bodyOf(l), id as CreatorStature) }))}
        />
        {!grown && <p className="charHint">{GROWN_ONLY}</p>}
      </Sec>
      <LimbsFold library={library} look={look} later={later} change={change} />
      <section className="charCreatorSec" aria-label="More">
        <h4 className="charCreatorSecT">
          <button type="button" className="charFold" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}<span>More: the legs and the widths</span>
          </button>
          {more && reset(['legs', ...MORE_WIDTHS], 'the legs and the widths')}
        </h4>
        {more && (
          <>
            <Slider label="Legs" value={b.legs ?? 1} min={0.9} max={1.1} step={0.01} format={legsText} hint="The legs for the body's height" onChange={v => setBody({ legs: v }, 'creator.legs')} />
            {MORE_WIDTHS.map(width)}
            <p className="charHint">The sliders change the one body every part is pinned to, so the clothes, the hair and the poses follow.</p>
          </>
        )}
      </section>
    </>
  )
}

// ---- Face: its shape and each feature, the lips' colour, and marks ----
function FaceTab({ library, look, change }: TabProps) {
  const skin = slotColour(library, look, 'skin')
  return (
    <>
      {FACE_ROWS.map(r => (
        <Sec key={r.category} title={r.title} note={r.note}>
          <Tiles
            library={library} look={look} category={r.category} crop={r.crop} onPick={id => change(l => choose(l, r.category, id))}
            variant={r.category === 'ears' ? (l, id) => choose({ ...l, parts: { ...l.parts, hair: ['hair.buzz'] } }, 'ears', id) : undefined}
          />
          {r.category === 'mouth' && (
            <Colour
              label="Lips" value={look.colours.lips ?? null} swatches={swatchesOf(library, 'lips')} none="Natural, from the skin" shown={naturalLips(skin)}
              onChange={v => change(l => setColour(l, 'lips', v), 'creator.lips')}
            />
          )}
        </Sec>
      ))}
    </>
  )
}

// ---- Hair and colours: the hairstyle and facial hair, and the colours of the skin, the hair (the brows and beard follow), the eyes and the card's tile ----
function HairTab({ library, look, change }: TabProps) {
  const colour = (slot: CreatorSlot, label: string, group: string) => (
    <Colour label={label} value={look.colours[slot] ?? null} shown={slotColour(library, look, slot)} swatches={swatchesOf(library, slot)} onChange={v => { if (v) change(l => setColour(l, slot, v), group) }} />
  )
  return (
    <>
      <Sec title="Hairstyle" note={`${partsIn(library, 'hair').length} in the library`}>
        <Tiles library={library} look={look} category="hair" crop="head" onPick={id => change(l => choose(l, 'hair', id))} />
      </Sec>
      <Sec title="Facial hair">
        <Tiles library={library} look={look} category="facialHair" crop="face" onPick={id => change(l => choose(l, 'facialHair', id))} />
      </Sec>
      <Sec title="Skin">{colour('skin', 'Skin', 'creator.skin')}</Sec>
      <Sec title="Hair" note="The brows and the beard follow">{colour('hair', 'Hair', 'creator.hair')}</Sec>
      <Sec title="Eyes">{colour('eyes', 'Eyes', 'creator.eyes')}</Sec>
      <Sec title="Card" note="The tile behind the portrait">
        <Colour label="Tile" value={look.tile || DEFAULT_TILE} swatches={TILES} onChange={v => { if (v) change(l => ({ ...l, tile: v }), 'creator.tile') }} />
      </Sec>
    </>
  )
}

// ---- Pose and emotion (R2): a stance, then an emotion, its level and its variation, each by picture on the writer's own character; part of the look at a point.
// Nothing is posed: a variation lays what it takes in (the arms, the hands, the legs) over the stance. An emotion pressed again is taken off. ----
function PoseTab({ library, look, change }: TabProps) {
  const tile = look.tile || DEFAULT_TILE
  const stances = useMemo(() => stancesOf(library), [library])
  const pose = stances.some(p => p.id === look.pose) ? look.pose : 'standing'
  const emotions = useMemo(() => library.emotions ?? [], [library])
  const pick = emotionOf(library, look)
  const emotion = emotions.find(e => e.id === pick?.id)
  const set = (to: Partial<CreatorLookEmotion> | null) => change(x => withEmotion(library, x, to))
  const stanceLooks = useMemo(() => stances.map(p => ({ p, look: { ...look, pose: p.id } })), [stances, look])
  // Each emotion's face at the level picked (the middle one with none picked); each level's face of the emotion picked; and its variations made for the level.
  const at = pick?.level ?? 5, picked = pick?.id
  const faceLooks = useMemo(() => emotions.map(e => ({ e, look: tileLook(library, { ...look, emotion: { id: e.id, level: at, variation: 'A' } }, 'face') })), [library, emotions, look, at])
  const levelLooks = useMemo(() => (picked ? LEVELS.map(l => ({ l, look: tileLook(library, { ...look, emotion: { id: picked, level: l, variation: 'A' } }, 'face') })) : []), [library, look, picked])
  const variations = pick ? offeredAt(library, pick.id, pick.level) : []
  // A plain face of the admin's own (in no emotion) is still a choice; the calm one is what no emotion shows.
  const plain = library.expressions.filter(x => isPlain(x) && x.id !== 'neutral')
  const takes = (v: string) => { const a = pick ? areasOf(library, pick.id, v) : []; return a.length > 0 ? `The face, ${a.map(x => AREA_NAMES[x].toLowerCase()).join(', ')}` : 'The face only' }
  return (
    <>
      <Sec title="Stance" note={`${stances.length} in the library`}>
        <div className="charTiles charTiles--tall" role="group" aria-label="stance choices">
          {stanceLooks.map(({ p, look: l }) => (
            <button key={p.id} type="button" className="charTile" aria-pressed={pose === p.id} onClick={() => change(x => ({ ...x, pose: p.id }))}>
              <CreatorArt library={library} look={l} crop="figure" label="" className="charTilePic charTilePic--tall" style={{ background: tile }} />
              <span className="charTileCap">{p.name}</span>
            </button>
          ))}
        </div>
      </Sec>
      <Sec title="Emotion" note={emotion ? 'Press it again to take it off' : `${emotions.length} in the library`}>
        <div className="charTiles" role="group" aria-label="emotion choices">
          {faceLooks.map(({ e, look: l }) => (
            <button key={e.id} type="button" className="charTile" aria-pressed={pick?.id === e.id} onClick={() => set(pick?.id === e.id ? null : { id: e.id })}>
              <CreatorArt library={library} look={l} crop="face" label="" className="charTilePic" tile={tile} />
              <span className="charTileCap">{e.name}</span>
            </button>
          ))}
        </div>
      </Sec>
      {pick && emotion && (
        <>
          <Sec title="Level" note={`${pick.level} · ${wordOf(emotion, pick.level)}`}>
            <div className="charTiles charTiles--ten" role="group" aria-label="level choices">
              {levelLooks.map(({ l, look: lk }) => (
                <button key={l} type="button" className="charTile" aria-pressed={pick.level === l} aria-label={`Level ${l}: ${wordOf(emotion, l)}`} onClick={() => set({ level: l })}>
                  <CreatorArt library={library} look={lk} crop="face" label="" className="charTilePic" tile={tile} />
                  <span className="charTileCap">{l}</span>
                </button>
              ))}
            </div>
          </Sec>
          <Sec title="Variation" note={variations.length > 1 ? `${variations.length} made for level ${pick.level}` : `Only the face is made for level ${pick.level}`}>
            <div className="charTiles charTiles--tall" role="group" aria-label="variation choices">
              {variations.map(v => (
                <button key={v} type="button" className="charTile" aria-pressed={pick.variation === v} aria-label={`Variation ${v}`} title={takes(v)} onClick={() => set({ variation: v })}>
                  <CreatorArt library={library} look={{ ...look, emotion: { ...pick, variation: v } }} crop="figure" label="" className="charTilePic charTilePic--tall" style={{ background: tile }} />
                  <span className="charTileCap">{v}</span>
                </button>
              ))}
            </div>
          </Sec>
        </>
      )}
      {plain.length > 0 && (
        <Sec title="Other faces" note={`${plain.length} in no emotion`}>
          <div className="charTiles" role="group" aria-label="other face choices">
            {plain.map(x => (
              <button key={x.id} type="button" className="charTile" aria-pressed={!pick && look.expression === x.id} onClick={() => change(y => ({ ...y, emotion: null, expression: !pick && y.expression === x.id ? 'neutral' : x.id }))}>
                <CreatorArt library={library} look={tileLook(library, { ...look, emotion: null, expression: x.id }, 'face')} crop="face" label="" className="charTilePic" tile={tile} />
                <span className="charTileCap">{x.name}</span>
              </button>
            ))}
          </div>
        </Sec>
      )}
      <p className="charHint">The stance and the emotion are part of the look at a story point, like the clothes: a change at a point keeps them from that point on.</p>
    </>
  )
}

// ---- Clothes and accessories: the colour of what is worn, then each kind of garment ----
function ClothesTab({ library, look, change, ties }: TabProps & { ties: Worn[] }) {
  const worn = GARMENTS.flatMap(cat => chosenIn(library, look, cat).map(id => library.parts.find(p => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p))
  const [picked, setPicked] = useState<string | null>(null)
  const garment = worn.find(p => p.id === picked) ?? worn[0]
  const pick = (cat: CreatorCategory, id: string | null) => {
    change(l => choose(l, cat, id))
    if (id) setPicked(id)
  }
  return (
    <>
      <Sec title={garment ? `Colour of the ${garment.name.toLowerCase()}` : 'Colour'} note={garment ? CATEGORY_NAMES[garment.category] : undefined}>
        {worn.length === 0 ? <p className="charHint">Nothing is worn: pick a garment below to colour it.</p> : (
          <>
            {worn.length > 1 && (
              <div className="charRow" role="group" aria-label="Which to colour">
                {worn.map(p => <button key={p.id} type="button" className="charChip" aria-pressed={p.id === garment?.id} onClick={() => setPicked(p.id)}>{p.name}</button>)}
              </div>
            )}
            {garment && (
              <Colour
                key={garment.id} label={`Colour of the ${garment.name.toLowerCase()}`} value={look.partColours?.[garment.id] ?? null} none="Its usual colour"
                shown={slotColour(library, look, garment.slot)} swatches={clothesSwatches(library, garment.slot)}
                onChange={v => change(l => setPartColour(l, garment.id, v), `creator.colour.${garment.id}`)}
              />
            )}
            <p className="charHint">Layers go on in order: the top, the bottoms, the outer layer, then the accessories. The shadow follows the colour.</p>
          </>
        )}
      </Sec>
      {ties.length > 0 && (
        <Sec title="Worn items" note="From the Items library">
          <ul className="charCreatorWorn">
            {ties.map(w => (
              <li key={`${w.item.id}:${w.part}`}>
                The {(library.parts.find(p => p.id === w.part)?.name ?? w.part).toLowerCase()} is {w.item.name}: {w.held ? 'worn here, while they have it.' : 'not worn here, since they do not have it.'}
              </li>
            ))}
          </ul>
        </Sec>
      )}
      {CLOTHES_ROWS.map(r => (
        <Sec key={r.category} title={r.title} note={r.note}>
          <Tiles
            library={library} look={look} category={r.category} crop={r.crop} onPick={id => pick(r.category, id)}
            cropFor={r.category === 'accessory' ? tileCropOf : undefined}
          />
        </Sec>
      ))}
    </>
  )
}
