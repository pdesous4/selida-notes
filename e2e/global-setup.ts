import { writeFixtureDecks } from './fixtures'

// Runs once before the whole e2e suite: generates the synthetic slide decks
// every test imports (see fixtures.ts).
export default async function globalSetup(): Promise<void> {
  await writeFixtureDecks()
}
