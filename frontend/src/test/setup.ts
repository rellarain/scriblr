import '@testing-library/jest-dom'
import { afterEach, vi } from 'vitest'
import { __resetSettingsForTests } from '../settings/settingsStore'
import { __resetDragEndedForTests } from '../components/tiles/tileDragBus'
import { __resetPlanStoreForTests } from '../assets/Interfaces/writer/schedule/planStore'
import { __resetLearningForTests } from '../assets/Interfaces/learning/learningStore'
import { __resetCastForTests } from '../assets/Interfaces/writer/characters/castStore'
import { __resetItemsForTests } from '../assets/Interfaces/writer/items/itemStore'
import { __resetItemKindsForTests } from '../assets/Interfaces/writer/items/itemKinds'
import { __resetItemWritesForTests } from '../assets/Interfaces/writer/items/itemWrites'
import { __resetChapterTextsForTests } from '../assets/Interfaces/writer/items/chapterTexts'
import { __resetCharacterLibraryForTests } from '../assets/Interfaces/writer/characters/creator/libraryStore'
import { __resetPlacesForTests } from '../assets/Interfaces/writer/maps/placesStore'
import { __resetBiomesForTests } from '../assets/Interfaces/writer/maps/mapBiomes'
import { __resetShapeLibraryForTests } from '../assets/Interfaces/writer/maps/mapShapeStore'
import { __resetWorldLinksForTests } from '../assets/Interfaces/writer/links/linkStore'
import { __resetWorldNavForTests } from '../assets/Interfaces/writer/links/worldNav'
import { __resetLevelNavForTests } from '../assets/Interfaces/writer/levels/levelNav'
import { __resetChannelsForTests } from '../channels/channelStore'
import { __resetDictionaryForTests } from '../dictionary/dictionaryStore'
import { __resetResourcesForTests } from '../channels/resourcesStore'
import { __resetStaffForTests } from '../feedback/staffStore'
import { __resetMineForTests } from '../feedback/mineStore'
import { __resetPlanForTests } from '../plan/projectPlanStore'
import { __resetRosterForTests } from '../staff/rosterStore'
import { __resetSupportForTests } from '../support/supportStores'
import { __resetAccountForTests } from '../account/accountStore'
import { __resetNotificationsForTests } from '../notifications/notificationStore'
import { __resetCalendarForTests } from '../schedule/calendarStore'

// jsdom lays nothing out, and has no boxes for a range of text at all: the draft's editor asks for them to bring the caret into view.
if (typeof Range !== 'undefined' && !Range.prototype.getClientRects) {
  const box = { x: 0, y: 0, left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }
  Range.prototype.getClientRects = () => [box] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => box
}

// What one test leaves behind must not reach the next: stubbed globals (fetch, ResizeObserver, ...), the browser storage the stores read,
// and the settings store itself. (React Testing Library unmounts what a test rendered on its own.)
afterEach(() => {
  vi.unstubAllGlobals()
  // (A test that runs in Node has no window or storage.)
  try { window.localStorage.clear(); window.sessionStorage.clear() } catch { /* storage unavailable, or no window */ }
  __resetSettingsForTests()
  __resetDragEndedForTests()
  __resetPlanStoreForTests()
  __resetLearningForTests()
  __resetResourcesForTests()
  __resetPlacesForTests()
  __resetBiomesForTests()
  __resetShapeLibraryForTests()
  __resetCastForTests()
  __resetItemsForTests()
  __resetItemKindsForTests()
  __resetItemWritesForTests()
  __resetChapterTextsForTests()
  __resetCharacterLibraryForTests()
  __resetWorldLinksForTests()
  __resetWorldNavForTests()
  __resetLevelNavForTests()
  __resetChannelsForTests()
  __resetDictionaryForTests()
  __resetStaffForTests()
  __resetMineForTests()
  __resetPlanForTests()
  __resetRosterForTests()
  __resetSupportForTests()
  __resetAccountForTests()
  __resetNotificationsForTests()
  __resetCalendarForTests()
})
