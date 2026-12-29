/**
 * Spec discovery-core R17 (walk 2026-12-29): typing "damus" sent five list
 * requests, one per keystroke. The filter must change once, after typing pauses.
 */
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterBar } from '../components/FilterBar';
import type { RelayFilters } from '../lib/types';

function Harness({ onChange }: { onChange: (f: RelayFilters) => void }) {
  const [filters, setFilters] = useState<RelayFilters>({ health: 'online' });
  return <FilterBar filters={filters} onFilterChange={f => { onChange(f); setFilters(f); }} />;
}

describe('search box', () => {
  it('changes the filter once for a typed word, after typing pauses', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.type(screen.getByPlaceholderText(/search relays/i), 'damus');
    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange).toHaveBeenLastCalledWith({ health: 'online', search: 'damus' });
  });

  it('keeps a chip clicked while the search is still waiting', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.type(screen.getByPlaceholderText(/search relays/i), 'nos');
    await userEvent.click(screen.getByRole('button', { name: 'Can search' }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ health: 'online', nips: '50', search: 'nos' }));
  });
});
