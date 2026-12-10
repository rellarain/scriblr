// What the design system says about each card: its id, the folder it lives in (components/<dir>/), the group it is listed under, a
// one-line summary and the height of its frame. Plain data, read by the cards (cards.tsx) and by the generator (scripts/design-system).

export interface CardMeta { id: string; dir: string; title: string; group: string; summary: string; height: number }

export const CARD_META: CardMeta[] = [
  {
    id: 'level-panels', dir: 'LevelPanels', title: 'Level panels, headers and tabs', group: 'Layout', height: 620,
    summary: "The Dash and the open project at Min, Mid and Max, each with its header, 30x30 icon tabs and quick actions; the project's Plot, Outline, Draft and Review consoles side by side at Max.",
  },
  {
    id: 'learning', dir: 'LearningLevels', title: 'Learning: five stacked levels', group: 'Layout', height: 640,
    summary: 'The Learning interface (LUI): the Desk (Continue, To review and the Catalog), the open Course (its Home), its Module, the Lesson and the Article (its reading, exercises and practice) as stacked levels, each with its tabs, the deepest focused and the others in a side column; locks and what they need; checks drawn from their banks, with the score reasoning; the exam as the pre-test and the post-test, and the certificate; the course project, each practice checked on it (Met or Not yet) and Open in the Writer; the time learned, and the Desk’s Time this week against the study sessions; disputing an answer marked wrong; staff courses and recertifying them.',
  },
  {
    id: 'split-tiles', dir: 'SplitTiles', title: 'Tiles, split grid and dividers', group: 'Layout', height: 520,
    summary: 'The open tiles on a split grid: drag a title bar to move a tile, a divider to resize. The layout is remembered.',
  },
  {
    id: 'dashboard', dir: 'Dashboard', title: 'Schedule console and Dash', group: 'Layout', height: 760,
    summary: 'The Schedule: goals, activity as a grid or lines, a week of shifts with the backlog beside it, analytics and a review, each a tile; then the scratchpad and the project tiles.',
  },
  {
    id: 'book-cover', dir: 'BookCover', title: 'Book editor (the Outline console)', group: 'Outline', height: 660,
    summary: "A book's card in the Outline console opened into its editor: title, synopsis, colour, time system, Plotlines, goals and deadlines with their timeline, stats and preview formatting.",
  },
  {
    id: 'outline-cards', dir: 'OutlineCards', title: 'Outline cards', group: 'Outline', height: 660,
    summary: "The Outline console's nested cards: series, books, arcs and chapters, and a chapter's acts, scenes and moments, each a step deeper than the one it sits in, ending in light inputs.",
  },
  {
    id: 'plotpoint-tiles', dir: 'PlotpointTiles', title: 'Plotpoint tiles', group: 'Outline', height: 640,
    summary: "Plotpoints placed on a scene or a moment (in the Outline's cards and the Draft's boxes) and listed in Review's Compare, in their category colours.",
  },
  {
    id: 'plot-presets', dir: 'PlotPresets', title: 'Plot presets', group: 'Outline', height: 700,
    summary: "Admin > Configuration > Plot, where presets are set up, saved as drafts and published one by one, and the Plot sidebar's + Preset that adds a published preset to a project.",
  },
  {
    id: 'instructor', dir: 'Instructor', title: 'Instructor: the Learning builder', group: 'Outline', height: 700,
    summary: 'Admin > Instructor, where the Learning curricula and courses are written: a tree of courses, modules, lessons, articles (with their exercises and practice) and their quiz, test and exam, beside the open item: requirements, waits, banks and their draw, what each question covers and practice checks, with the Save cluster; a course’s staff roles and recertification; Figures: a course’s question statistics, progress and qualified helpers.',
  },
  {
    id: 'maps', dir: 'Maps', title: 'Maps: the setting builder', group: 'Outline', height: 700,
    summary: 'Project > Maps, where the setting is mapped: the list of maps at nine levels (nested ones under their map), the canvas where biome areas, templates, library shapes, markers, in space stars, planets and orbits, and in buildings walls with doors and windows on floors are placed over a base, and the biomes, shapes, layers and fields beside it, with the Save cluster.',
  },
  {
    id: 'map-biomes', dir: 'MapBiomes', title: 'Map biomes and shapes', group: 'Outline', height: 700,
    summary: 'Admin > Configuration > Maps, in two tabs: the biomes every project draws its maps with (colour, name, group and levels) and the default shapes its Shapes panel offers (added from My shapes; name, kind, levels and order), each saved as a draft and published as a whole.',
  },
  {
    id: 'channels', dir: 'Channels', title: 'Channels: the channel list', group: 'Feedback', height: 640,
    summary: "Admin > Configuration > Channels: the app's one interface > console > component > feature list that feedback, plans, chats, queues and the Help guides point at; rename, add, drag into order and delete, a node in use refused with the reason.",
  },
  {
    id: 'feedback', dir: 'Feedback', title: 'Feedback: from the Help tile to voting', group: 'Feedback', height: 720,
    summary: "The feedback pipeline up to the Project Plan: a console's Help tile (guides, Send feedback as a statement, a chat with the people who support the console, My feedback with where each stands and the questions asked of you), the Helper's side of a chat, the Queue console (the switchboard by tier, and each queue's people, chats and levels for admins), the Helper's schedule, the Helper's Inbox (check each message's subject, verb and tone; Learning's disputes, approved for a share of credit or declined with why), the Office's Voting and Channel Management (the statements, lumped by subject and verb, with votes and corrections) and the user's Notifications.",
  },
  {
    id: 'project-plan', dir: 'ProjectPlan', title: 'Project Plan: plans per part of the app', group: 'Feedback', height: 720,
    summary: "Admin > Project Plan: the channel list beside a part's feedback statements (accept or veto) and its procedures, processes, tasks and routines, with My work, a Timeline and a Board over the same plan.",
  },
  {
    id: 'staff', dir: 'Staff', title: 'Staff: roster, organisation and SLA', group: 'Feedback', height: 640,
    summary: 'Admin > Office and Configuration > SLA: one roster by department and support tier, departments and teams with their directors and managers, helper hours, instructors, role gates and the courses each person finished, hiring and terming, and the time plan work has per priority before it goes up.',
  },
  {
    id: 'office', dir: 'Office', title: 'Office: seven tiles with tabs', group: 'Feedback', height: 640,
    summary: "Admin > Office as seven tiles, each with its parts as tabs in its title bar and a picker where it is about one of several things: Site (departments), Department, Team, Channel (a console's helper-checked feedback), Desk (Voting, Toning, Explication), Admin/Helper (training, promote, demote, term, helper hours) and User (hire).",
  },
  {
    id: 'characters', dir: 'Characters', title: 'Characters: the cast builder', group: 'Outline', height: 760,
    summary: 'Project > Characters, where the cast is built: the list of characters and, in the Look section, the character creator: the whole figure and the portrait cropped from it, with the inventory, beside five tabs (body, face, hair and colours, clothes and accessories, pose and expression) of picture tiles, swatches and sliders.',
  },
  {
    id: 'character-figure', dir: 'CharacterFigure', title: 'Character creator: the figure', group: 'Outline', height: 980,
    summary: "The character creator's renderer (C2): the starter set drawn flat with its one shadow tone. Figures stretched by the sliders (average, heavier, slighter, taller, a child), each with its own face, hair, clothes and colours, and the portrait crop; the six poses, the clothes following the arms and legs; faces from the starter set's head shapes, eyes, brows, noses, mouths, facial hair, marks and hairstyles.",
  },
  {
    id: 'item-pictures', dir: 'ItemPictures', title: 'Item pictures', group: 'Outline', height: 1000,
    summary: "The starter item pictures (C2d) in the character creator's flat look, by the admin's item kinds as an item's picture tiles offer them, each in its own colour; one picture in each of the colours it offers; and the sizes the Items library, an item and the lists draw them at.",
  },
  {
    id: 'creator-editor', dir: 'CreatorEditor', title: "Designer: the character creator's library", group: 'Outline', height: 1000,
    summary: "Admin > Designer (C4, C5), where the character creator's library is kept, in tabs: Parts (the library by group and category with each part's state, the part on the admin's grey base body with its widths, joints and points, drawn, pinned and edited, its fit on other bodies and the tile writers see) Poses (made by dragging the base body's joints), Expressions (made by moving the face's landmarks, which the eyes, brows and mouths follow) and Items (the item pictures, drawn on their square, and the list of item kinds), saved as one draft and published one by one.",
  },
  {
    id: 'items', dir: 'Items', title: 'Items: the library of things that change hands', group: 'Outline', height: 700,
    summary: 'Project > Items, where the things that pass from hand to hand are kept: the library with who has each item at a chosen point, and the open item with its kind, whether it is counted, its states over the story, who has it from which chapter or scene on (characters together, a place, another item it is inside, or nobody known, with how many) and the links it belongs to, with the Save cluster.',
  },
  {
    id: 'shelf', dir: 'Shelf', title: 'Book shelf and spines', group: 'Outline', height: 260,
    summary: 'Spines on a board, grouped by series; the selected book swivels into its cover.',
  },
  {
    id: 'draft-page', dir: 'DraftPage', title: 'Draft page, formatted copy and flag pane', group: 'Draft', height: 700,
    summary: "The Draft console: the outline pane, the page with its faint boxes and the plot pane; then Review's formatted copy with its reaction bars and the flag pane in the margin.",
  },
  {
    id: 'controls', dir: 'Controls', title: 'Buttons, inputs and alerts', group: 'Controls', height: 620,
    summary: 'Small and icon buttons, tabs, the segmented switch, fields, chips, alert and muted text, and the save control.',
  },
  {
    id: 'hue-slider', dir: 'HueSlider', title: 'Hue slider and colour range', group: 'Controls', height: 420,
    summary: "A level's colour as one row: an Inherit toggle, the hue's degrees in a chip, the track (30 to 180 degrees round the parent's hue, or the whole wheel at 360) and a range button, drawn at the zone's own saturation and lightness.",
  },
  {
    id: 'markup', dir: 'Markup', title: 'Markup: the editor and the formatted text', group: 'Controls', height: 760,
    summary: "Scriblr's own markup for Resources articles and Learning lessons: headings from ###### down to #, lists from > to >>>>, quotes, bold and italic, and knowledge checks (partial credit, answers that earn nothing with why, keyword checks, free writing); the editor's Write, Read-only and Side by side views, its checks and cheat sheet, and Copy as plain text.",
  },
  {
    id: 'reader', dir: 'Reader', title: 'Reader: pages, rails and consoles', group: 'Reader', height: 760,
    summary: 'The Nook, the Library and a book: earlier pages as rails, consoles as an icon, a tile or the full console, the credit pill, the Book page with its level badge, edge tabs, clubs and reviews, the e-reader (Pages), and the plan, borrow and review dialogs.',
  },
  {
    id: 'app-shell', dir: 'AppShell', title: 'App shell: the UUI bar, the rails, All Interfaces and the drawer', group: 'Shell', height: 640,
    summary: 'The whole app: the UUI bar (the user card, the Clock and the Schedule strip), HUI\'s and AUI\'s rails with their panels, and the Writer expanded in its frame (minimize goes back to All Interfaces).',
  },
  {
    id: 'sky-toggle', dir: 'SkyToggle', title: 'Sky toggle', group: 'Shell', height: 110,
    summary: "The header's 120x30 painted sky: a sun or moon button that steps the zone, and the time that follows the clock.",
  },
  {
    id: 'theme-settings', dir: 'ThemeSettings', title: 'Theme settings panel', group: 'Shell', height: 640,
    summary: 'Where a user chooses the four hues of each zone and when each zone starts.',
  },
  {
    id: 'icons', dir: 'Icons', title: 'Icons', group: 'Foundations', height: 700,
    summary: 'Every icon, drawn on a 24 grid with a 1.8 stroke and round caps in the current colour, and the six reaction hearts.',
  },
]
