import { useCallback, useState } from 'react'
import type { DeckSummary } from '../../../shared/deck'
import { joinPath } from '../lib/join-path'

export interface CourseBrowser {
  courses: string[] | null
  decksByCourse: Record<string, DeckSummary[]>
  expandedCourse: string | null
  reload: () => Promise<void>
  toggleCourse: (courseName: string) => Promise<void>
  expandCourse: (courseName: string) => Promise<void>
  refreshCourses: () => Promise<void>
  refreshDecks: (courseName: string) => Promise<void>
}

// Drives HomeScreen's course/deck list: fetches on demand rather than once,
// so a deck imported elsewhere in the session (or a course typed fresh into
// the import screen) always shows up without its own cache-invalidation
// logic. refreshCourses/refreshDecks (unlike reload) don't reset
// expandedCourse - used after a rename or delete so the course you were
// looking at doesn't visibly collapse out from under you.
export function useCourseBrowser(libraryRoot: string): CourseBrowser {
  const [courses, setCourses] = useState<string[] | null>(null)
  const [decksByCourse, setDecksByCourse] = useState<Record<string, DeckSummary[]>>({})
  const [expandedCourse, setExpandedCourse] = useState<string | null>(null)

  const reload = useCallback(async (): Promise<void> => {
    setExpandedCourse(null)
    setDecksByCourse({})
    const names = await window.api.listCourses(libraryRoot)
    setCourses(names)
  }, [libraryRoot])

  const refreshCourses = useCallback(async (): Promise<void> => {
    const names = await window.api.listCourses(libraryRoot)
    setCourses(names)
  }, [libraryRoot])

  const refreshDecks = useCallback(
    async (courseName: string): Promise<void> => {
      const decks = await window.api.listDecks(joinPath(libraryRoot, courseName))
      setDecksByCourse((previous) => ({ ...previous, [courseName]: decks }))
    },
    [libraryRoot]
  )

  async function expandCourse(courseName: string): Promise<void> {
    setExpandedCourse(courseName)
    await refreshDecks(courseName)
  }

  async function toggleCourse(courseName: string): Promise<void> {
    if (expandedCourse === courseName) {
      setExpandedCourse(null)
      return
    }
    setExpandedCourse(courseName)
    if (decksByCourse[courseName]) return
    await refreshDecks(courseName)
  }

  return {
    courses,
    decksByCourse,
    expandedCourse,
    reload,
    toggleCourse,
    expandCourse,
    refreshCourses,
    refreshDecks
  }
}
