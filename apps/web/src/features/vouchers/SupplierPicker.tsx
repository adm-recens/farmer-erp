import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { SupplierOption } from '../../api/types.js';

interface PickerOption {
  id: string;
  name: string;
}

export function SupplierPicker({
  suppliers,
  value,
  onChange,
}: {
  suppliers: SupplierOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedName = suppliers.find((supplier) => supplier.id === value)?.name ?? '';

  useEffect(() => {
    setQuery(selectedName);
  }, [selectedName]);

  const options = useMemo<PickerOption[]>(() => {
    const needle = query.trim().toLowerCase();
    const matches = needle
      ? suppliers.filter((supplier) => supplier.name.toLowerCase().includes(needle))
      : suppliers;
    return [{ id: '', name: 'All suppliers' }, ...matches.map((supplier) => ({ id: supplier.id, name: supplier.name }))];
  }, [query, suppliers]);

  function commit(option: PickerOption) {
    onChange(option.id);
    setQuery(option.id ? option.name : '');
    setOpen(false);
    setActiveIndex(0);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, options.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      if (open && options[activeIndex]) {
        event.preventDefault();
        commit(options[activeIndex]);
      }
    } else if (event.key === 'Escape') {
      setOpen(false);
      setQuery(selectedName);
    }
  }

  return (
    <div className="combobox">
      <input
        type="text"
        role="combobox"
        className="input"
        aria-label="Supplier search"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder="All suppliers"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(0);
        }}
        onFocus={() => {
          setOpen(true);
          if (query === selectedName) setQuery('');
        }}
        onBlur={() => {
          blurTimer.current = setTimeout(() => setOpen(false), 120);
        }}
        onKeyDown={handleKeyDown}
      />
      {open ? (
        <ul className="combobox-list" id={listId} role="listbox" aria-label="Suppliers">
          {options.length === 1 ? (
            <li className="combobox-option" role="option" aria-disabled="true" aria-selected={false}>
              No suppliers found
            </li>
          ) : (
            options.map((option, index) => (
              <li
                key={option.id || 'all'}
                role="option"
                aria-selected={option.id === value}
                data-active={index === activeIndex ? 'true' : undefined}
                className="combobox-option"
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (blurTimer.current) clearTimeout(blurTimer.current);
                  commit(option);
                }}
                onMouseEnter={() => setActiveIndex(index)}
              >
                {option.name}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
