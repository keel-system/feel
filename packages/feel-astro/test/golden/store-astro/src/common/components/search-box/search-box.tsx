import { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/cn';
import { searchBoxVariants, type SearchBoxVariants } from './search-box.variants';

export interface SearchBoxProps extends SearchBoxVariants {
  /** What is searched now (it lives in the URL). */
  value: string;
  /** Accessible name of the box. */
  label: string;
  placeholder?: string;
  /** Search while typing, once it pauses; otherwise on Enter. */
  live?: boolean;
  onSearch: (term: string) => void;
  className?: string;
}

/** A search box (role=searchbox) over a collection. */
export function SearchBox({ value, label, placeholder, live = false, onSearch, size, className }: SearchBoxProps) {
  const [term, setTerm] = useState(value);
  const sent = useRef(value);
  const latest = useRef(onSearch);
  useEffect(() => {
    latest.current = onSearch;
  });
  const send = (text: string) => {
    const trimmed = text.trim();
    if (trimmed === sent.current) return;
    sent.current = trimmed;
    latest.current(trimmed);
  };
  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(() => {
      const trimmed = term.trim();
      if (trimmed === sent.current) return;
      sent.current = trimmed;
      latest.current(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [live, term]);
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        send(term);
      }}
    >
      <label className={cn(searchBoxVariants({ size }), className)}>
        <input type="search" className="grow" aria-label={label} placeholder={placeholder} value={term} onChange={(event) => setTerm(event.target.value)} />
      </label>
    </form>
  );
}
