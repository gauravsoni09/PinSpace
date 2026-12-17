import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import hashtags from "../data/hashtags";

function getWordRange(value, cursor) {
  const position = Math.min(cursor, value.length);
  let start = position;
  let end = position;

  while (start > 0 && !/\s/.test(value[start - 1])) start -= 1;
  while (end < value.length && !/\s/.test(value[end])) end += 1;

  return { start, end, query: value.slice(start, position) };
}

function HashtagAutocompleteTextarea({ value, onChange, ...textareaProps }) {
  const textareaRef = useRef(null);
  const containerRef = useRef(null);
  const pendingSelectionRef = useRef(null);
  const listId = useId();
  const [cursor, setCursor] = useState(value.length);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const { maxLength, className, onKeyDown, onClick, onFocus, ...restProps } = textareaProps;
  const wordRange = getWordRange(value, cursor);
  const normalizedQuery = wordRange.query.replace(/^#/, "").toLowerCase();
  const startsWithHash = wordRange.query === "#";

  const suggestions = useMemo(() => {
    if ((!normalizedQuery && !startsWithHash) || (normalizedQuery && !/^[a-z0-9_]+$/.test(normalizedQuery))) {
      return [];
    }

    const existing = new Set((value.match(/#[a-z0-9_]+/gi) || []).map((tag) => tag.toLowerCase()));
    return hashtags
      .filter((tag) => (!normalizedQuery || tag.slice(1).startsWith(normalizedQuery)) && !existing.has(tag))
      .slice(0, 8);
  }, [normalizedQuery, startsWithHash, value]);

  const isOpen = !dismissed && suggestions.length > 0;
  const selectedIndex = Math.min(activeIndex, suggestions.length - 1);

  useEffect(() => {
    const dismissOutside = (event) => {
      if (!containerRef.current?.contains(event.target)) setDismissed(true);
    };

    document.addEventListener("mousedown", dismissOutside);
    return () => document.removeEventListener("mousedown", dismissOutside);
  }, []);

  useLayoutEffect(() => {
    if (pendingSelectionRef.current === null) return;

    const selection = pendingSelectionRef.current;
    pendingSelectionRef.current = null;
    textareaRef.current?.focus();
    textareaRef.current?.setSelectionRange(selection, selection);
    setCursor(selection);
  }, [value]);

  function chooseSuggestion(tag) {
    const before = value.slice(0, wordRange.start);
    const after = value.slice(wordRange.end);
    const separator = after.startsWith(" ") ? "" : " ";
    const replacement = `${tag}${separator}`;
    const nextValue = `${before}${replacement}${after}`;

    if (maxLength && nextValue.length > maxLength) return;

    const nextCursor = before.length + tag.length + 1;
    pendingSelectionRef.current = nextCursor;
    onChange(nextValue);
    setDismissed(true);
    setActiveIndex(0);
  }

  function handleKeyDown(event) {
    if (isOpen && event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % suggestions.length);
      return;
    }

    if (isOpen && event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + suggestions.length) % suggestions.length);
      return;
    }

    if (isOpen && (event.key === "Enter" || event.key === "Tab")) {
      event.preventDefault();
      chooseSuggestion(suggestions[selectedIndex]);
      return;
    }

    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setDismissed(true);
      return;
    }

    onKeyDown?.(event);
  }

  return (
    <div ref={containerRef} className="relative">
      <textarea
        {...restProps}
        ref={textareaRef}
        value={value}
        maxLength={maxLength}
        className={className}
        aria-autocomplete="list"
        aria-controls={isOpen ? listId : undefined}
        aria-expanded={isOpen}
        onChange={(event) => {
          onChange(event.target.value);
          setCursor(event.target.selectionStart);
          setActiveIndex(0);
          setDismissed(false);
        }}
        onClick={(event) => {
          setCursor(event.currentTarget.selectionStart);
          setDismissed(false);
          onClick?.(event);
        }}
        onFocus={(event) => {
          setCursor(event.currentTarget.selectionStart);
          setDismissed(false);
          onFocus?.(event);
        }}
        onKeyUp={(event) => setCursor(event.currentTarget.selectionStart)}
        onKeyDown={handleKeyDown}
      />
      {isOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label="Hashtag suggestions"
          className="absolute left-0 right-0 top-full z-50 mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-2 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
        >
          {suggestions.map((tag, index) => (
            <button
              key={tag}
              type="button"
              role="option"
              aria-selected={index === selectedIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseSuggestion(tag)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                index === selectedIndex
                  ? "bg-red-600 text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default HashtagAutocompleteTextarea;
