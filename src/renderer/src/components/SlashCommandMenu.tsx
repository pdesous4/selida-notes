import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import type { SuggestionKeyDownProps, SuggestionProps } from '@tiptap/suggestion'
import type { SlashCommandItem } from '../tiptap/slash-command'

export interface SlashCommandMenuRef {
  onKeyDown: (props: SuggestionKeyDownProps) => boolean
}

type SlashCommandMenuProps = SuggestionProps<SlashCommandItem, SlashCommandItem>

export const SlashCommandMenu = forwardRef<SlashCommandMenuRef, SlashCommandMenuProps>(
  function SlashCommandMenu(props, ref) {
    const [selected, setSelected] = useState(0)

    // The item list changes as the query narrows; keep the highlight on a
    // valid, visible item rather than one that may have scrolled out.
    useEffect(() => setSelected(0), [props.items])

    function select(index: number): void {
      const item = props.items[index]
      if (item) props.command(item)
    }

    useImperativeHandle(ref, () => ({
      onKeyDown: ({ event }) => {
        if (props.items.length === 0) return false
        if (event.key === 'ArrowDown') {
          setSelected((current) => (current + 1) % props.items.length)
          return true
        }
        if (event.key === 'ArrowUp') {
          setSelected((current) => (current - 1 + props.items.length) % props.items.length)
          return true
        }
        if (event.key === 'Enter') {
          select(selected)
          return true
        }
        return false
      }
    }))

    if (props.items.length === 0) {
      return (
        <div className="slash-menu">
          <div className="slash-menu-empty">No matching blocks</div>
        </div>
      )
    }

    return (
      <div className="slash-menu">
        {props.items.map((item, index) => (
          <button
            type="button"
            key={item.title}
            className={'slash-menu-item' + (index === selected ? ' slash-menu-item-active' : '')}
            onMouseDown={(event) => {
              event.preventDefault()
              select(index)
            }}
            onMouseEnter={() => setSelected(index)}
          >
            <span className="slash-menu-item-title">{item.title}</span>
            <span className="slash-menu-item-description">{item.description}</span>
          </button>
        ))}
      </div>
    )
  }
)
