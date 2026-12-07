import { describe, expect, it } from 'vitest'
import { inboxHiddenOf, moveBefore, moveInRail, railSetupOf, setShown, shownInRail } from './railSetup'

const IDS = ['outbox', 'inbox', 'office', 'projectPlan', 'organizer']

describe("AUI's rail setup (the shell round, SH4)", () => {
  it('starts with every console in its first order, the Organizer hidden', () => {
    const setup = railSetupOf(null, IDS)
    expect(setup).toEqual({ order: IDS, hidden: ['organizer'] })
    expect(shownInRail(setup)).toEqual(['outbox', 'inbox', 'office', 'projectPlan'])
  })

  it('reads a saved setup against the consoles there are: gone ones dropped, new ones after', () => {
    expect(railSetupOf({ order: ['office', 'gone', 'outbox', 'office'], hidden: [] }, IDS)).toEqual({ order: ['office', 'outbox', 'inbox', 'projectPlan', 'organizer'], hidden: [] })
  })

  it('moves a console up or down, and not past either end', () => {
    const setup = railSetupOf(null, IDS)
    expect(moveInRail(setup, 'office', -1).order).toEqual(['outbox', 'office', 'inbox', 'projectPlan', 'organizer'])
    expect(moveInRail(setup, 'outbox', -1)).toBe(setup)
    expect(moveInRail(setup, 'organizer', 1)).toBe(setup)
  })

  it('moves a console dragged in the rail before another, or to the end', () => {
    const setup = railSetupOf(null, IDS)
    expect(moveBefore(setup, 'projectPlan', 'inbox').order).toEqual(['outbox', 'projectPlan', 'inbox', 'office', 'organizer'])
    expect(moveBefore(setup, 'outbox', null).order).toEqual(['inbox', 'office', 'projectPlan', 'organizer', 'outbox'])
  })

  it('shows and hides a console', () => {
    const setup = railSetupOf(null, IDS)
    expect(setShown(setup, 'organizer', true).hidden).toEqual([])
    expect(setShown(setup, 'office', false).hidden).toEqual(['organizer', 'office'])
  })

  it("reads the Inbox's filters", () => {
    expect(inboxHiddenOf(null)).toEqual([])
    expect(inboxHiddenOf({ hidden: ['done', 'nonsense'] })).toEqual(['done'])
  })
})
