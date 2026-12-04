import { useEffect, useRef, useState } from 'react';
import { TextInput } from 'react-native';
import { useThemeColor } from '../../../theme/use-theme-color';
import { cn } from '../../lib/cn';
import { searchBoxVariants, type SearchBoxVariants } from './search-box.variants';

export interface SearchBoxProps extends SearchBoxVariants {
  /** What is searched now (it lives in the route params). */
  value: string;
  /** Accessible name of the box. */
  label: string;
  placeholder?: string;
  /** Search while typing, once it pauses; otherwise on the keyboard's search key. */
  live?: boolean;
  onSearch: (term: string) => void;
  className?: string;
}

/** How long typing must pause before a live search is sent. */
const PAUSE_MS = 300;

/** A search box (role searchbox) over a collection. */
export function SearchBox({ value, label, placeholder, live = false, onSearch, size, className }: SearchBoxProps) {
  const [term, setTerm] = useState(value);
  // What is searched changed from outside (back, a link): the box shows it.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setTerm(value);
  }
  const latest = useRef(onSearch);
  const placeholderColor = useThemeColor('base-content', 0.4);
  useEffect(() => {
    latest.current = onSearch;
  });
  useEffect(() => {
    if (!live || term === value) return;
    const timer = setTimeout(() => latest.current(term), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [live, term, value]);
  const submit = () => onSearch(term);
  return (
    <TextInput
      role="searchbox"
      aria-label={label}
      placeholder={placeholder ?? label}
      placeholderTextColor={placeholderColor}
      value={term}
      onChangeText={setTerm}
      onSubmitEditing={submit}
      returnKeyType="search"
      autoCorrect={false}
      clearButtonMode="while-editing"
      className={cn(searchBoxVariants({ size }), className)}
    />
  );
}
