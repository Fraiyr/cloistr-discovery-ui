/**
 * Spec discovery-core R32 (walk 2026-12-29): at 390 px the filters filled the
 * first 830 px and the first relay card was below the fold. Under 600 px the
 * feature chips and advanced filters fold behind a Filters button; search and
 * health stay visible.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterBar } from '../components/FilterBar';

function stubWidth(narrow: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: narrow, media: q, addEventListener: () => {}, removeEventListener: () => {},
  }));
}
afterEach(() => vi.unstubAllGlobals());

describe('filters on a phone', () => {
  it('fold the feature chips and advanced filters behind a Filters button', async () => {
    stubWidth(true);
    render(<FilterBar filters={{}} onFilterChange={() => {}} />);
    expect(screen.getByPlaceholderText(/search relays/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /online/ })).toBeInTheDocument();
    expect(screen.queryByText('Features:')).toBeNull();
    expect(screen.queryByRole('button', { name: /advanced filters/ })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByText('Features:')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide filters' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('say how many folded filters are on', () => {
    stubWidth(true);
    render(<FilterBar filters={{ nips: '50,42', payment: 'free' }} onFilterChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Filters (3)' })).toBeInTheDocument();
  });

  it('are not folded on a wide screen', () => {
    stubWidth(false);
    render(<FilterBar filters={{}} onFilterChange={() => {}} />);
    expect(screen.getByText('Features:')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Filters/ })).toBeNull();
  });
});
