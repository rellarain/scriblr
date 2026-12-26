import type { ReactNode } from 'react'

export interface IconProps {
  size?: number
  className?: string
}

function IconBase({ size = 21, className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  )
}

export function UserIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20a8 8 0 0 1 16 0" />
  </IconBase>
}

export function BookFaceIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="3" width="16" height="18" rx="1.5" />
    <path d="M8 3v18" strokeWidth={2.6} />
    <path d="M14 3v8l2.5-2.5 2.5 2.5v-8" />
  </IconBase>
}

export function PencilIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 20l1-5L16 4l4 4L9 19l-5 1Z" />
    <path d="M14 6l4 4" />
  </IconBase>
}

// A typewriter (the Writer: its interface button and tile, and the buttons that open a project in it): paper in a rounded body, two keys
// either side and the space bar.
export function TypewriterIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M7 9V4h10v5" />
    <path d="M3 11.5A2.5 2.5 0 0 1 5.5 9h13a2.5 2.5 0 0 1 2.5 2.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
    <path d="M6.5 13h1M9.5 13h1M13.5 13h1M16.5 13h1" />
    <path d="M8 16.5h8" />
  </IconBase>
}

export function ShieldIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" />
  </IconBase>
}

export function GlobeIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18" />
    <path d="M12 3a14 14 0 0 1 0 18" />
    <path d="M12 3a14 14 0 0 0 0 18" />
  </IconBase>
}

// A funnel (the Office's Channel tile: feedback and queues filtered to one console).
export function FilterIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 5h16l-6 7.5v5.5l-4 2v-7.5z" />
  </IconBase>
}

// A desk with a drawer (the Office's Desk tile: an admin's own validation of feedback).
export function DeskIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M2 9h20" />
    <path d="M4 9v11M20 9v11" />
    <path d="M13 9v5h7" />
    <path d="M15.5 11.5h2" />
  </IconBase>
}

// A clipboard with lines (the Office's Admin/Helper tile: one staff member's record).
export function ClipboardIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="5" y="4" width="14" height="17" rx="2" />
    <rect x="9" y="2.5" width="6" height="3" rx="1" />
    <path d="M8.5 11h7M8.5 15h5" />
  </IconBase>
}

export function SwapIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 8h13M13 4l4 4-4 4" />
    <path d="M20 16H7M11 12l-4 4 4 4" />
  </IconBase>
}

export function BriefcaseIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="7" width="18" height="12" rx="2" />
    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M3 12h18" />
  </IconBase>
}

export function CloseIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M6 6l12 12M18 6L6 18" />
  </IconBase>
}

export function GraduationCapIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M2 9l10-5 10 5-10 5-10-5Z" />
    <path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" />
    <path d="M22 9v6" />
  </IconBase>
}

export function LockIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" strokeWidth={2.6} />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeWidth={2.6} />
  </IconBase>
}

export function UnlockIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" strokeWidth={2.6} />
    <path d="M8 11V7a4 4 0 0 1 7.5-2" strokeWidth={2.6} />
  </IconBase>
}

export function ChatBubblesIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="4" width="13" height="9" rx="2" fill="currentColor" stroke="none" />
    <rect x="8" y="9" width="13" height="9" rx="2" />
  </IconBase>
}

export function WrenchIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M14.7 6.3a4 4 0 0 1-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 1 5.4-5.4l-3 3-2-2 3-3Z" />
  </IconBase>
}

export function BarChartIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="14" width="4" height="7" />
    <rect x="10" y="9" width="4" height="12" />
    <rect x="16" y="4" width="4" height="17" />
  </IconBase>
}

// A project plan: horizontal bars on a graph, each starting where the one above it is under way (a Gantt chart).
export function GanttIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 3v17h17" />
    <rect x="7" y="5.5" width="6" height="2.5" />
    <rect x="10" y="10" width="7" height="2.5" />
    <rect x="13" y="14.5" width="6" height="2.5" />
  </IconBase>
}

export function InboxIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 4h16l2 8v7a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7L4 4Z" />
    <path d="M2 12h5l2 3h6l2-3h5" />
  </IconBase>
}

// The Inbox's tray, open, with an arrow going up out of it -- feedback completed and sent on (HUI's Outbox).
export function OutboxIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M2 13v6a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-6" />
    <path d="M2 13h5l2 3h6l2-3h5" />
    <path d="M12 11V3M8.5 6.5 12 3l3.5 3.5" />
  </IconBase>
}

// A hexagon, not a literal gear -- IconBase's shared strokeLinejoin="round"
// rounds its corners automatically, no separate arc path needed.
export function GearIcon(props: IconProps) {
  return <IconBase {...props}>
    <polygon points="12,2 20.66,7 20.66,17 12,22 3.34,17 3.34,7" strokeWidth={3.6} />
    <circle cx="12" cy="12" r="6" strokeWidth={3.6} />
  </IconBase>
}

// Three gears at different sizes (same hexagon+circle motif as GearIcon,
// just repeated) arranged like a gearbox -- the big gear meshing with a
// smaller one tucked against each side of it, all just touching, never
// overlapping -- rather than spread apart, so it reads as distinct from
// the plain single-gear Settings icon used everywhere else.
export function ConfigurationIcon(props: IconProps) {
  return <IconBase {...props}>
    <polygon points="8,5 13.2,8 13.2,14 8,17 2.8,14 2.8,8" strokeWidth={2} />
    <circle cx="8" cy="11" r="3.6" strokeWidth={2} />
    <polygon points="17.11,14.65 20.57,16.65 20.57,20.65 17.11,22.65 13.65,20.65 13.65,16.65" strokeWidth={1.5} />
    <circle cx="17.11" cy="18.65" r="2.4" strokeWidth={1.5} />
    <polygon points="15.89,1.58 18.31,2.98 18.31,5.78 15.89,7.18 13.47,5.78 13.47,2.98" strokeWidth={1} />
    <circle cx="15.89" cy="4.38" r="1.68" strokeWidth={1} />
  </IconBase>
}

export function PeopleIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="9" cy="8" r="3" />
    <circle cx="17" cy="8" r="3" />
    <path d="M3 20v-1a6 6 0 0 1 6-6 6 6 0 0 1 6 6v1" />
    <path d="M15 13.5A6 6 0 0 1 21 19v1" />
  </IconBase>
}

export function ToningIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 10h.01M16 10h.01" />
    <path d="M8 14q4 4 8 0" />
  </IconBase>
}

export function FrownIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 10h.01M16 10h.01" />
    <path d="M8 16q4 -4 8 0" />
  </IconBase>
}

export function MixedFaceIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 10h.01M16 10h.01" />
    <path d="M8 14l8 2" />
  </IconBase>
}

export function NeutralFaceIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 10h.01M16 10h.01" />
    <path d="M8 15h8" />
  </IconBase>
}

export function SortingIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 5h16l-6 8v6l-4-2v-4L4 5Z" />
  </IconBase>
}

// Put in order: A over Z beside an arrow down.
export function SortAzIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 10.5 7 4l3 6.5M5 8.5h4M4.5 14h5L4.5 20.5h5" />
    <path d="M17 4v16M13.5 16.5 17 20l3.5-3.5" />
  </IconBase>
}

export function ExplicatingIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </IconBase>
}

export function VotingIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M1 7l2 2.5L9 3" />
    <path d="M13 3l8 7M21 3l-8 7" />
    <text x="5" y="21" fontSize="12" fontWeight="700" fill="currentColor" stroke="none" textAnchor="middle">{'&'}</text>
    <text x="17" y="21" fontSize="12" fontWeight="700" fill="currentColor" stroke="none" textAnchor="middle">?</text>
  </IconBase>
}

export function QuestionIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 9a3 3 0 1 1 4.2 2.75C12.4 12.15 12 12.7 12 13.5" />
    <path d="M12 17.5v.01" />
  </IconBase>
}

export function CheckIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M5 12.5l4.5 4.5L19 7" />
  </IconBase>
}

export function CheckboxIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="M8 12.5l2.5 2.5L16 9" />
  </IconBase>
}

export function IntegratingIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 5h4l7 7M3 12h11M3 19h4l7-7M14 12h6" />
  </IconBase>
}

export function EnvelopeIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 7l9 6 9-6" />
  </IconBase>
}

export function TeamIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="8" cy="9" r="3" />
    <circle cx="16" cy="9" r="3" />
    <circle cx="12" cy="16" r="3" />
  </IconBase>
}

export function BuildingIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="5" y="3" width="14" height="18" rx="1" />
    <path d="M9 7h2M13 7h2M9 12h2M13 12h2" />
    <path d="M10 21v-4h4v4" />
  </IconBase>
}

export function LibraryIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 9L12 3l9 6" />
    <path d="M3 9h18" />
    <path d="M6 9v10M10 9v10M14 9v10M18 9v10" />
    <path d="M3 19h18" />
  </IconBase>
}

export function LayoutMiniIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <rect x="15" y="4" width="6" height="16" rx="1" fill="currentColor" stroke="none" />
  </IconBase>
}

export function LayoutMidiIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="4" width="18" height="16" rx="1.5" />
    <rect x="11" y="4" width="10" height="16" rx="1" fill="currentColor" stroke="none" />
  </IconBase>
}

export function LayoutMaxIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="4" width="18" height="16" rx="1.5" fill="currentColor" />
  </IconBase>
}

// Minimise a tile: it shrinks to its icon in the console's tab bar.
export function MinimizeIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M5 19h14" />
  </IconBase>
}

// A window: an interface opened whole in its tile on All Interfaces (Open here, the shell's round 2, SR7).
export function OpenHereIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="5" y="5" width="14" height="14" rx="1" />
  </IconBase>
}

// The four corners pointing in: a maximised tile, shrunk back to its place.
export function ShrinkIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 9h6V3" />
    <path d="M21 9h-6V3" />
    <path d="M3 15h6v6" />
    <path d="M21 15h-6v6" />
  </IconBase>
}

export function ExpandIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 3H3v6" />
    <path d="M15 3h6v6" />
    <path d="M3 15v6h6" />
    <path d="M21 15v6h-6" />
  </IconBase>
}

export function QueueIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="5" width="16" height="4" rx="1" />
    <rect x="4" y="10" width="16" height="4" rx="1" />
    <rect x="4" y="15" width="16" height="4" rx="1" />
  </IconBase>
}

export function PlusIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 5v14M5 12h14" />
  </IconBase>
}

export function CalendarIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </IconBase>
}

export function HelpIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7" />
    <path d="M12 17h.01" strokeWidth={2.6} />
  </IconBase>
}

// Same circle outline as HelpIcon, with an "i" instead of a "?".
export function InfoIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" strokeWidth={2.2} />
    <path d="M12 7.5h.01" strokeWidth={2.8} />
  </IconBase>
}

// A trunk splitting into two branches, each ending in a node -- for
// Plot's category/subcategory/plotline branching structure.
// Plot: its levels, indented (a category, then what hangs from it).
export function PlotIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 5h8M9 10h11M9 15h11M4 20h8" /></IconBase>
}

// Outline: boxes in boxes (a book, an arc, a chapter, each inside the one above).
export function OutlineIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <rect x="6.5" y="8" width="11" height="8" rx="1.2" />
    <path d="M9.5 12h5" />
  </IconBase>
}

// Draft: a quill.
export function DraftIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M19 4C12 4 7 9 7 16C13 16 18 11 19 4Z" />
    <path d="M7 16L4 20M10.5 12.5L15 8" />
  </IconBase>
}

// Revision: pages stacked as versions, the top one with a text caret at the end of its line.
export function RevisionIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M8 7V5a2 2 0 012-2h7a2 2 0 012 2v10a2 2 0 01-2 2h-1" />
    <rect x="4" y="7" width="12" height="14" rx="2" />
    <path d="M7.5 11.5h5M7.5 16.5h3.5M13.3 14.5v4" />
  </IconBase>
}

// Project: a folder.
export function FolderIcon(props: IconProps) {
  return <IconBase {...props}><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" /></IconBase>
}

// The project template: a filled folder with a plus cut out of it (the background shows through the plus).
export function FolderPlusIcon(props: IconProps) {
  return <IconBase {...props}>
    <path
      fill="currentColor" stroke="none" fillRule="evenodd"
      d="M2.5 7A2.5 2.5 0 015 4.5h4.2l2 2.2H19A2.5 2.5 0 0121.5 9.2v8.3A2.5 2.5 0 0119 20H5a2.5 2.5 0 01-2.5-2.5zM11.1 10.2v2.4H8.7v1.8h2.4v2.4h1.8v-2.4h2.4v-1.8h-2.4v-2.4z"
    />
  </IconBase>
}

export function BookmarkIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M6 3h12v18l-6-4-6 4V3Z" />
  </IconBase>
}

// Arrow out of a box -- exporting content out to a file.
export function ExportIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="14" width="16" height="6" rx="1" />
    <path d="M12 13V3M8 7l4-4 4 4" />
  </IconBase>
}

// The tray with an arrow going in -- bring a file into the app (Import).
export function ImportIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="14" width="16" height="6" rx="1" />
    <path d="M12 3v10M8 9l4 4 4-4" />
  </IconBase>
}

// Two sheets, one over the other -- make a copy (Duplicate).
export function CopyIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="9" y="9" width="11" height="11" rx="1.5" />
    <path d="M5 15V5a1 1 0 0 1 1-1h10" />
  </IconBase>
}

// A single page with text lines -- draft editing (Page Console).
export function PageIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="5" y="3" width="14" height="18" rx="1.5" />
    <path d="M8 8h8M8 12h8M8 16h5" />
  </IconBase>
}

// Two overlapping pages -- formatted preview (Pages Console), distinct
// from the single-page PageIcon above.
export function PagesIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="7" y="2" width="13" height="17" rx="1.5" />
    <rect x="4" y="6" width="13" height="17" rx="1.5" />
  </IconBase>
}

// An open book: two pages meeting at the spine -- the story's own order (the plotpoint order toggle).
export function BookOpenIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 6C9.6 4.4 6.6 4 3.5 4.6v13.2c3.1-.6 6.1-.2 8.5 1.4 2.4-1.6 5.4-2 8.5-1.4V4.6C17.4 4 14.4 4.4 12 6z" />
    <path d="M12 6v13.2" />
  </IconBase>
}

export function TrashIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 7h16M9 7V4h6v3" />
    <path d="M6 7l1 13h10l1-13" />
    <path d="M10 11v6M14 11v6" />
  </IconBase>
}

export function ChevronRightIcon(props: IconProps) {
  return <IconBase {...props}><path d="M9 6l6 6-6 6" /></IconBase>
}

export function ChevronDownIcon(props: IconProps) {
  return <IconBase {...props}><path d="M6 9l6 6 6-6" /></IconBase>
}

export function ChevronLeftIcon(props: IconProps) {
  return <IconBase {...props}><path d="M15 6l-6 6 6 6" /></IconBase>
}

// Six-dot drag grip.
export function GripIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="9" cy="6" r="1.4" fill="currentColor" />
    <circle cx="15" cy="6" r="1.4" fill="currentColor" />
    <circle cx="9" cy="12" r="1.4" fill="currentColor" />
    <circle cx="15" cy="12" r="1.4" fill="currentColor" />
    <circle cx="9" cy="18" r="1.4" fill="currentColor" />
    <circle cx="15" cy="18" r="1.4" fill="currentColor" />
  </IconBase>
}

const HEART = 'M12 20.4C5.6 15.7 3 12.6 3 9.2A4.7 4.7 0 0 1 7.7 4.5c1.8 0 3.4 1 4.3 2.6.9-1.6 2.5-2.6 4.3-2.6A4.7 4.7 0 0 1 21 9.2c0 3.4-2.6 6.5-9 11.2z'
// Its lower half, full; the crack down it; and the two halves it breaks into.
const HEART_HALF_FULL = 'M3.3 11.2c.7 2.7 3.3 5.4 8.7 9.2 5.4-3.8 8-6.5 8.7-9.2z'
const HEART_CRACK = 'M12 7.1l-2 3.2 3.6 2.5-2.2 3.5'
const HEART_LEFT = 'M11 19.6C5.2 15.2 3 12.4 3 9.2A4.7 4.7 0 0 1 7.7 4.5c1.5 0 2.8.7 3.7 1.8L9.6 9.6l2.6 2.6-2 2.8z'
const HEART_RIGHT = 'M13 19.6c5.8-4.4 8-7.2 8-10.4a4.7 4.7 0 0 0-4.7-4.7c-1.3 0-2.5.5-3.3 1.4l-1.3 3.5 2.6 2.7-2 2.9z'

// A reaction's strength as one heart (a sentence's like or dislike, levels 1 to 3), not a stack of them:
//   like     1 a heart outline, 2 filled halfway, 3 filled;
//   dislike  1 cracked, 2 broken in two outlined halves, 3 two filled halves falling apart.
export function ReactionHeartIcon({ kind, level, ...props }: IconProps & { kind: 'like' | 'dislike'; level: 1 | 2 | 3 }) {
  if (kind === 'like') {
    return <IconBase {...props}>
      <path d={HEART} fill={level === 3 ? 'currentColor' : 'none'} />
      {level === 2 && <path d={HEART_HALF_FULL} fill="currentColor" stroke="none" />}
    </IconBase>
  }
  if (level === 1) {
    return <IconBase {...props}>
      <path d={HEART} />
      <path d={HEART_CRACK} />
    </IconBase>
  }
  const fill = level === 3 ? 'currentColor' : 'none'
  return <IconBase {...props}>
    <path d={HEART_LEFT} transform={level === 3 ? 'rotate(-8 11 20) translate(-1.1 0)' : 'translate(-.7 0)'} fill={fill} />
    <path d={HEART_RIGHT} transform={level === 3 ? 'rotate(8 13 20) translate(1.2 .2)' : 'translate(.9 .4)'} fill={fill} />
  </IconBase>
}

// The desk's four reactions (the Writer as a desk, D8), one heart each: like is the outline, love the heart filled, dislike the outline with one
// line straight down its centre, hate the filled heart split evenly down its centre.
const HEART_SIDE_LEFT = 'M12 20.4C5.6 15.7 3 12.6 3 9.2A4.7 4.7 0 0 1 7.7 4.5c1.8 0 3.4 1 4.3 2.6z'
const HEART_SIDE_RIGHT = 'M12 7.1c.9-1.6 2.5-2.6 4.3-2.6A4.7 4.7 0 0 1 21 9.2c0 3.4-2.6 6.5-9 11.2z'
export type Reaction = 1 | 2 | -1 | -2
export const REACTION_NAME: Record<Reaction, string> = { 1: 'Like', 2: 'Love', [-1]: 'Dislike', [-2]: 'Hate' }
export function FourHeartIcon({ value, ...props }: IconProps & { value: Reaction }) {
  if (value === -2) {
    return <IconBase {...props}>
      <path d={HEART_SIDE_LEFT} transform="translate(-1.5 0)" fill="currentColor" />
      <path d={HEART_SIDE_RIGHT} transform="translate(1.5 0)" fill="currentColor" />
    </IconBase>
  }
  return <IconBase {...props}>
    <path d={HEART} fill={value === 2 ? 'currentColor' : 'none'} />
    {value === -1 && <path d="M12 7.1V20.4" />}
  </IconBase>
}

export function ClockIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </IconBase>
}

export function ListIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
  </IconBase>
}

export function ArcIcon(props: IconProps) {
  return <IconBase {...props}><path d="M3 19C6 5 18 5 21 19" /></IconBase>
}

export function ReactionIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01" />
  </IconBase>
}

export function FlagIcon(props: IconProps) {
  return <IconBase {...props}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></IconBase>
}

export function SentenceIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 8h16M4 12h10M4 16h13" /></IconBase>
}

export function EyeIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </IconBase>
}

export function SunIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" />
  </IconBase>
}

// The sun half risen on the horizon with five rays fanning out from its middle (dawn).
export function SunriseIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 19h18M7 19a5 5 0 0 1 10 0" />
    <path d="M12 12V9M15.5 12.94l1.5-2.6M8.5 12.94L7 10.34M18.06 15.5l2.6-1.5M5.94 15.5l-2.6-1.5" />
  </IconBase>
}

// The sun half set on the horizon under horizontal streaks of cloud across the sky (dusk).
export function SunsetIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 19h18M7 19a5 5 0 0 1 10 0" />
    <path d="M4 11.5h9M16 11.5h4M9 7.5h11M4 3.5h7" />
  </IconBase>
}

export function MoonIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />
  </IconBase>
}

export function SaveIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
    <path d="M8 3v5h7V3" />
    <path d="M7 21v-7h10v7" />
  </IconBase>
}

// Undo and redo: a curved arrow turning back, and its mirror.
export function UndoIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
  </IconBase>
}

export function RedoIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H10a6 6 0 0 0 0 12h3" />
  </IconBase>
}

// A counter-clockwise arrow: go back to the last saved version.
export function RestoreIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 4v5h5" />
    <path d="M3.5 9A9 9 0 1 1 3 12" />
  </IconBase>
}

// The four awareness eyes (a plotpoint placed on a moment): the pupil looks
// forward, left or right, or the eye is closed.
const EYE_OUTLINE = 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z'
export function EyeForwardIcon(props: IconProps) {
  return <IconBase {...props}><path d={EYE_OUTLINE} /><circle cx="12" cy="12" r="3" /></IconBase>
}
export function EyeLeftIcon(props: IconProps) {
  return <IconBase {...props}><path d={EYE_OUTLINE} /><circle cx="8.6" cy="12" r="3" /></IconBase>
}
export function EyeRightIcon(props: IconProps) {
  return <IconBase {...props}><path d={EYE_OUTLINE} /><circle cx="15.4" cy="12" r="3" /></IconBase>
}
export function EyeClosedIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 10c2.6 4.4 15.4 4.4 18 0" />
    <path d="M6 14l-1.6 2.2M12 15.4V18M18 14l1.6 2.2" />
  </IconBase>
}

export function SearchIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </IconBase>
}

// The Reader's icons (the same 24px stroke set): consoles, actions, reading controls.
export function HomeIcon(props: IconProps) {
  return <IconBase {...props}><path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6" /></IconBase>
}
export function StackIcon(props: IconProps) {
  return <IconBase {...props}><path d="M3 8l9-4 9 4-9 4zM3 12l9 4 9-4M3 16l9 4 9-4" /></IconBase>
}
export function JournalIcon(props: IconProps) {
  return <IconBase {...props}><path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h4" /></IconBase>
}
export function FeedIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 5a15 15 0 0115 15M4 11a9 9 0 019 9M5 19h.01" /></IconBase>
}
export function CatalogIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></IconBase>
}
export function ShelvesIcon(props: IconProps) {
  return <IconBase {...props}><path d="M3 20h18M5 20V9h4v11M11 20V5h4v15M17 20V11h3v9" /></IconBase>
}
export function ShelfIcon(props: IconProps) {
  return <IconBase {...props}><path d="M7 3h6v18H7zM15 6l4 1-3 14-3.5-1M9 8h2M9 16h2" /></IconBase>
}
export function SparkleIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2zM19 17v4M17 19h4" /></IconBase>
}
export function DiceIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <circle cx="9" cy="9" r="1.1" fill="currentColor" />
    <circle cx="15" cy="9" r="1.1" fill="currentColor" />
    <circle cx="12" cy="12" r="1.1" fill="currentColor" />
    <circle cx="9" cy="15" r="1.1" fill="currentColor" />
    <circle cx="15" cy="15" r="1.1" fill="currentColor" />
  </IconBase>
}
export function HistoryIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 7v5l3 2M3 12a9 9 0 109-9M3 4v5h5" /></IconBase>
}
export function CoverIcon(props: IconProps) {
  return <IconBase {...props}><path d="M6 3h12v18H6zM9 7h6M9 11h6" /></IconBase>
}
export function FrontIcon(props: IconProps) {
  return <IconBase {...props}><path d="M5 4h8l4 4v12H5zM13 4v4h4M8 12h6M8 16h6" /></IconBase>
}
export function BackIcon(props: IconProps) {
  return <IconBase {...props}><path d="M7 3h10v18H7zM10 7h4M10 11h4M10 15h2M4 6v12" /></IconBase>
}
export function BodyIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 6h16M4 10h16M4 14h12M4 18h16" /></IconBase>
}
export function HeartIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z" /></IconBase>
}
export function CrackedHeartIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11zM12 6.5l-2 3.5 3 2-2 3.5" /></IconBase>
}
export function FootnoteIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 4v16M5 8l14 8M19 8L5 16" /></IconBase>
}
export function NoteIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" /></IconBase>
}
export function SlidersIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4" /></IconBase>
}
export function LinkIcon(props: IconProps) {
  return <IconBase {...props}><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" /></IconBase>
}
export function TicketIcon(props: IconProps) {
  return <IconBase {...props}><path d="M3 8a2 2 0 002-2h14a2 2 0 002 2v8a2 2 0 00-2 2H5a2 2 0 00-2-2zM9 6v12" /></IconBase>
}
export function BagIcon(props: IconProps) {
  return <IconBase {...props}><path d="M5 8h14l-1 12H6zM9 8a3 3 0 016 0" /></IconBase>
}
export function FollowIcon(props: IconProps) {
  return <IconBase {...props}><path d="M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M19 8v6M16 11h6" /></IconBase>
}
export function StarIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.2 6.5 20.2l1-6.2L3 9.6l6.2-.9z" /></IconBase>
}
export function PlayIcon(props: IconProps) {
  return <IconBase {...props}><path d="M8 5l11 7-11 7z" /></IconBase>
}
export function FocusIcon(props: IconProps) {
  return <IconBase {...props}><path d="M8 3H5a2 2 0 00-2 2v3M16 3h3a2 2 0 012 2v3M8 21H5a2 2 0 01-2-2v-3M16 21h3a2 2 0 002-2v-3" /></IconBase>
}
export function ScrollIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4" /></IconBase>
}
export function TurnIcon(props: IconProps) {
  return <IconBase {...props}><path d="M5 4h14v16H5zM15 4v16" /></IconBase>
}
export function BellIcon(props: IconProps) {
  return <IconBase {...props}><path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0" /></IconBase>
}
export function TextSizeIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 19l5-14 5 14M6 14h6M16 9h5M18.5 9v10" /></IconBase>
}
export function ReturnIcon(props: IconProps) {
  return <IconBase {...props}><path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" /></IconBase>
}
export function QuoteIcon(props: IconProps) {
  return <IconBase {...props}><path d="M5 17c0-5 2-8 5-9M5 17h5v-5H5M14 17c0-5 2-8 5-9M14 17h5v-5h-5" /></IconBase>
}
export function GoalIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 12h.01" /></IconBase>
}
export function SpeakIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" /></IconBase>
}
export function HighlighterIcon(props: IconProps) {
  return <IconBase {...props}><path d="M14 4l6 6-8 8-6-6zM4 20h6M6 12l6 6" /></IconBase>
}
export function SpoilerIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 3l9 16H3zM12 10v4M12 17h.01" /></IconBase>
}
export function TreeIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 5h6M7 5v14M7 10h8M7 16h8M15 8v4M15 14v4" /></IconBase>
}
export function EyeOffIcon(props: IconProps) {
  return <IconBase {...props}><path d="M3 3l18 18M10 6a9 9 0 0111 6 9 9 0 01-2 3M6 8a9 9 0 00-3 4 9 9 0 007 5" /></IconBase>
}
export function FaceIcon(props: IconProps) {
  return <IconBase {...props}><path d="M12 21a9 9 0 100-18 9 9 0 000 18zM8 14a5 5 0 008 0M9 9.5h.01M15 9.5h.01" /></IconBase>
}
export function CardIcon(props: IconProps) {
  return <IconBase {...props}><path d="M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zM7 10h10M7 14h6" /></IconBase>
}

export function GridViewIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="4" width="4" height="4" />
    <rect x="10" y="4" width="4" height="4" />
    <rect x="16" y="4" width="4" height="4" />
    <rect x="4" y="10" width="4" height="4" />
    <rect x="10" y="10" width="4" height="4" />
    <rect x="16" y="10" width="4" height="4" />
    <rect x="4" y="16" width="4" height="4" />
    <rect x="10" y="16" width="4" height="4" />
    <rect x="16" y="16" width="4" height="4" />
  </IconBase>
}

export function LineChartIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 4v16h16" />
    <path d="M7 15l4-5 3 3 5-7" />
  </IconBase>
}

export function PauseIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="6" y="5" width="4" height="14" />
    <rect x="14" y="5" width="4" height="14" />
  </IconBase>
}

export function PrintIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M7 9V4h10v5" />
    <rect x="4" y="9" width="16" height="8" rx="1" />
    <rect x="7" y="14" width="10" height="6" />
  </IconBase>
}

// The calendar page the views and today share: one rounded square, a line across it 25% down dividing a narrow header (the top quarter) from the body (the
// rest) where the days would be. Each icon fills or leaves open the two parts differently.
const PAGE = { x: 3, y: 3, width: 18, height: 18, rx: 3 }
const PAGE_LINE = 'M3 7.5h18'
const PAGE_HEADER_FILL = 'M3 7.5V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v1.5Z'
const PAGE_BODY_FILL = 'M3 7.5h18V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z'

// Today: a rounded square with the day of the month in it (the day is today's where the icon is used; 31 is the widest, for the drawings).
export function TodayIcon({ day = 31, ...props }: IconProps & { day?: number }) {
  return <IconBase {...props}>
    <rect {...PAGE} />
    <text x="12" y="15.7" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="currentColor" stroke="none">{day}</text>
  </IconBase>
}

// The calendar's views: a year (the header filled, the body open), a month (the header open, the body filled), a week (both open, a stripe across the middle of the
// body filled, edge to edge) and a day (both open, one small square in the body filled).
export function ViewYearIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d={PAGE_HEADER_FILL} fill="currentColor" />
    <rect {...PAGE} />
    <path d={PAGE_LINE} />
  </IconBase>
}

// (The month's header is a little wider than the others', so that it reads beside the filled body.)
export function ViewMonthIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 8.8h18V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" fill="currentColor" />
    <rect {...PAGE} />
    <path d="M3 8.8h18" />
  </IconBase>
}

export function ViewWeekIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect {...PAGE} />
    <path d={PAGE_LINE} />
    <rect x="3" y="12.75" width="18" height="3" fill="currentColor" />
  </IconBase>
}

export function ViewDayIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect {...PAGE} />
    <path d={PAGE_LINE} />
    <rect x="10.5" y="12.75" width="3" height="3" fill="currentColor" />
  </IconBase>
}

// ---- the map builder ----

// A folded map with a pin.
export function MapIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2Z" />
    <path d="M9 4v14M15 6v14" />
  </IconBase>
}

export function BrushIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M18.5 3.5a2 2 0 0 1 2 2c0 .8-.4 1.4-1 2L12 14.5 9.5 12 17 4.5c.4-.5 1-1 1.5-1Z" />
    <path d="M9 13c-2.2 0-3.5 1.6-3.5 3.5 0 1-.6 2-2 3 3.5.8 8-.3 8-4" />
  </IconBase>
}

// A tilted pot tipping paint: the fill tool.
export function BucketIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4.5 12.5l7-7 7 7-6.2 6.2a2 2 0 0 1-2.8 0Z" />
    <path d="M9 3.5l3 3" />
    <path d="M20 15c0 1.2-.9 2.2-.9 3.1a.9.9 0 0 0 1.8 0C20.9 17.2 20 16.2 20 15Z" fill="currentColor" />
  </IconBase>
}

// A dropper: pick up the terrain under the pointer.
export function PipetteIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M14.5 5.5l4 4" />
    <path d="M16 4a2.1 2.1 0 0 1 3 3l-2 2-3-3Z" />
    <path d="M13.5 8l-8 8L4 20l4-1.5 8-8" />
  </IconBase>
}

// An anchor: a point that pins a shape where it is (shape types T4).
export function AnchorIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="5" r="2" />
    <path d="M12 7v13M8 11h8" />
    <path d="M5 14a7 7 0 0 0 14 0" />
  </IconBase>
}

// An open hand: drag the view.
export function HandIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8" />
    <path d="M8 12.5l-1.4-1.9a1.5 1.5 0 0 0-2.3 1.9L7 18a5 5 0 0 0 4 2h2.5a4.5 4.5 0 0 0 4.5-4.5V10.5a1.5 1.5 0 0 0-3 0" />
  </IconBase>
}

export function ZoomInIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5L20 20M10.5 7.5v6M7.5 10.5h6" />
  </IconBase>
}

export function ZoomOutIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5L20 20M7.5 10.5h6" />
  </IconBase>
}

// Four corners: fit the whole thing in view.
export function FitIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />
    <rect x="9" y="9" width="6" height="6" />
  </IconBase>
}

// Stacked sheets.
export function LayersIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 3l9 5-9 5-9-5Z" />
    <path d="M3 12.5l9 5 9-5M3 16.5l9 5 9-5" />
  </IconBase>
}

export function ChevronUpIcon(props: IconProps) {
  return <IconBase {...props}><path d="M6 15l6-6 6 6" /></IconBase>
}

// A square grid, for the grid overlay.
export function GridLinesIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="4" y="4" width="16" height="16" />
    <path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16" />
  </IconBase>
}

// The grid with a dot on one of its crossings: something that snaps to the grid.
export function GridSnapIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 9h16M4 15h16M9 4v16M15 4v16" />
    <circle cx="15" cy="15" r="2.6" />
  </IconBase>
}

// A dress form: the neck cap, the shoulders, bust and waist, and the stand with its foot (the Designer).
export function MannequinIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M10 5.200c0-1 .900-1.700 2-1.700s2 .700 2 1.700" />
    <path d="M10 5.200L6.800 6.600c-.800 2.600-.300 4.900 1.400 6.400L7 18h10l-1.200-5c1.700-1.500 2.200-3.800 1.400-6.400L14 5.200" />
    <path d="M12 18v3.500M9 21.500h6" />
  </IconBase>
}

// A shirt: its collar, short sleeves and body (a garment, in the Designer).
export function ShirtIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 4L4 6.500l1.500 4L8 9.500V20h8V9.500l2.500 1L20 6.500 15 4c-.500 1.400-1.600 2.200-3 2.200S9.500 5.400 9 4Z" />
  </IconBase>
}

// An arrow pointer: pick things and move them.
export function CursorIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M5 3l14 8-6 1.500L10 19Z" />
  </IconBase>
}

// A rubber stamp: put a symbol on the map.
export function StampIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 3h6v6l2 3H7l2-3Z" />
    <path d="M5 15h14v2H5ZM6 20h12" />
  </IconBase>
}

// A door in a wall with the arc it swings through: put a door or a window in a wall.
export function DoorIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 20h5M16 20h5M8 20V8" />
    <path d="M8 8a8 12 0 0 1 8 12" />
  </IconBase>
}

// A star with a path round it and a planet on the path: draw an orbit.
export function OrbitIcon(props: IconProps) {
  return <IconBase {...props}>
    <circle cx="12" cy="12" r="2.5" />
    <path d="M3 12a9 5.5 0 1 0 18 0a9 5.5 0 1 0-18 0" />
    <circle cx="19" cy="8.6" r="1.6" />
  </IconBase>
}

// Two places joined by a dashed way: plan a route (M4).
export function RouteIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M6 17c4 0 4-10 9-10" strokeDasharray="2.5 2.5" />
    <circle cx="6" cy="17" r="2.4" />
    <path d="M18 3.5a3 3 0 0 1 3 3c0 2.2-3 5-3 5s-3-2.8-3-5a3 3 0 0 1 3-3z" />
  </IconBase>
}

// A curved line with a point at each end: draw a line.
export function PathIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 18C4 8 12 18 12 11S20 6 20 6" />
    <circle cx="4" cy="18" r="1.6" fill="currentColor" />
    <circle cx="20" cy="6" r="1.6" fill="currentColor" />
  </IconBase>
}

// A polygon with a point at each corner: draw a region.
export function PolygonIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M5 8l9-3 5 7-4 7-9-2Z" />
    <circle cx="5" cy="8" r="1.4" fill="currentColor" />
    <circle cx="14" cy="5" r="1.4" fill="currentColor" />
    <circle cx="19" cy="12" r="1.4" fill="currentColor" />
    <circle cx="15" cy="19" r="1.4" fill="currentColor" />
    <circle cx="6" cy="17" r="1.4" fill="currentColor" />
  </IconBase>
}

// The outline of an island with a hill on it: draw a biome area (the land itself).
export function BiomeIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 13c0-5 4-8 8-8s9 2 8 7-3 8-8 8-8-2-8-7Z" />
    <path d="M7.5 15.5l3.5-5 2.5 3 1.5-1.5 2 3.5" />
  </IconBase>
}

// A ruler: measure a distance on the map.
export function RulerIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="2.500" y="8" width="19" height="8" rx="1" transform="rotate(-30 12 12)" />
    <path d="M8.500 10.500l1.500 2.600M12 8.500l1.500 2.600M15.500 6.500l1.500 2.600" />
  </IconBase>
}

// A picture: save the map as an image.
export function ImageIcon(props: IconProps) {
  return <IconBase {...props}>
    <rect x="3" y="4" width="18" height="16" rx="1.500" />
    <circle cx="9" cy="10" r="1.800" />
    <path d="M3.500 18l5.500-5.500 4 4 3-3 4.500 4.500" />
  </IconBase>
}

// A weight hanging from a line: mark the points of a shape that hang.
export function WeightIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 2.5v7" />
    <path d="M9.5 9.5h5" />
    <path d="M8.2 12.5h7.6L18 20.5H6z" />
  </IconBase>
}

// A shape and its mirror image either side of an upright line: flip a shape across.
export function FlipAcrossIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 3v18" strokeDasharray="2 2.5" />
    <path d="M9 7L3.5 17H9z" fill="currentColor" />
    <path d="M15 7l5.5 10H15z" />
  </IconBase>
}

// A shape and its mirror image either side of a level line: flip a shape down.
export function FlipDownIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3 12h18" strokeDasharray="2 2.5" />
    <path d="M7 9L17 3.5V9z" fill="currentColor" />
    <path d="M7 15l10 5.5V15z" />
  </IconBase>
}

// A box on an upright middle line: put a shape's middle on the middle across.
export function AlignAcrossIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 2.5v19" />
    <rect x="6" y="7.5" width="12" height="9" rx="1.200" />
  </IconBase>
}

// A box on a level middle line: put a shape's middle on the middle down.
export function AlignDownIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M2.5 12h19" />
    <rect x="7.5" y="6" width="9" height="12" rx="1.200" />
  </IconBase>
}

// Two overlapping squares, the front one filled: bring a shape forward.
export function ForwardIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 15H4V4h11v5" />
    <rect x="9" y="9" width="11" height="11" rx="1" fill="currentColor" />
  </IconBase>
}

// Two overlapping squares, the back one filled: send a shape back.
export function BackwardIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M9 15H4V4h11v5z" fill="currentColor" />
    <rect x="9" y="9" width="11" height="11" rx="1" />
  </IconBase>
}

// An arch between two posts: skin that joins two parts.
export function BridgeIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M2.5 19h19" />
    <path d="M4.5 19V9" />
    <path d="M19.5 19V9" />
    <path d="M4.5 9C8 15.5 16 15.5 19.5 9" />
  </IconBase>
}

// A pushpin: a plotpoint pinned to a paragraph, which moves with it.
export function PinIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 21v-6" />
    <path d="M8 3h8l-1 6 3 3H6l3-3z" />
  </IconBase>
}

// Two paragraphs with a dotted cut between them: split a paragraph in two at the caret.
export function SplitParagraphIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 5h16M4 9h10" />
    <path d="M4 15h16M4 19h10" />
    <path d="M17 12h3" strokeDasharray="1 2" />
  </IconBase>
}

// Three stars between two lines of text: a scene break.
export function SceneBreakIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 5h16M4 19h16" />
    <path d="M6 10.5v3M4.7 11.3l2.6 1.4M7.3 11.3l-2.6 1.4M12 10.5v3M10.7 11.3l2.6 1.4M13.3 11.3l-2.6 1.4M18 10.5v3M16.7 11.3l2.6 1.4M19.3 11.3l-2.6 1.4" />
  </IconBase>
}

// An arrow up to a line: move a paragraph to another moment.
export function MoveToIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 12h11" />
    <path d="M11 7l5 5-5 5" />
    <path d="M20 4v16" />
  </IconBase>
}

// A river winding between its banks, widening as it goes: draw a river from its source (ST7).
export function RiverIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M5 3c3 3-2 6 1 9s6 3 6 9" />
    <path d="M10 3c2 3-1 5 2 8s8 3 8 10" />
  </IconBase>
}

// A pool of water with a ripple on it: fill a hollow of the land with a lake (ST7).
export function LakeIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M4 13c0-4 4-7 8.5-6.5S20 9.5 20 13s-3.5 6-8 6-8-2-8-6z" />
    <path d="M9 12.5c1-.8 2-.8 3 0s2 .8 3 0" />
  </IconBase>
}

// A drop of water: the Water view, where rivers show the way they flow and lakes their level (ST7).
export function WaterIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M12 3c3.5 4.5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2.5-6.5 6-11z" />
    <path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.5" />
  </IconBase>
}

// Three rings one inside another, like the lines of a hill: draw a contour (ST8).
export function ContourIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M3.5 12.5c0-4.5 4-8 9-8s8 3.2 8 7.5-3.8 8-8.5 8-8.5-3-8.5-7.5z" />
    <path d="M7 12.5c0-2.6 2.4-4.5 5.3-4.5s4.7 1.8 4.7 4.2-2.2 4.5-5 4.5S7 15 7 12.5z" />
    <path d="M10.5 12.3c0-.9.8-1.6 1.8-1.6s1.6.7 1.6 1.5-.7 1.6-1.7 1.6-1.7-.6-1.7-1.5z" />
  </IconBase>
}

// A cross marking a point, with a little peak over it: place a spot height (ST8).
export function SpotHeightIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M6 14l6 6M12 14l-6 6" />
    <path d="M13 11l4-7 4 7z" />
  </IconBase>
}

// A hill with its contour lines: the Heights view, where contours and spot heights show their heights (ST8).
export function HeightsIcon(props: IconProps) {
  return <IconBase {...props}>
    <path d="M2.5 19l6.5-12 4 6 2.5-3.5L21.5 19z" />
    <path d="M6.5 14.5h5.5M14 14.5h3.5" />
  </IconBase>
}
