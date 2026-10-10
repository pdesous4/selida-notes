import type { SearchResult } from '../../../shared/search'

interface SearchResultsProps {
  results: SearchResult[]
  onOpenResult: (result: SearchResult) => void
}

export function SearchResults({ results, onOpenResult }: SearchResultsProps): React.JSX.Element {
  if (results.length === 0) {
    return <p className="search-results-empty">No matches.</p>
  }

  return (
    <ul className="search-results">
      {results.map((result) => (
        <li key={`${result.notesPath}-${result.page}`}>
          <button className="search-result" onClick={() => onOpenResult(result)}>
            <span className="search-result-location">
              {result.course} / {result.deckName} - Slide {result.page}
            </span>
            <span className="search-result-snippet">{result.snippet}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
