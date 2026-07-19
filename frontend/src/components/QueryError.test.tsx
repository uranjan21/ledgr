import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render';
import { QueryError } from './QueryError';

describe('QueryError', () => {
  it('shows what failed and why', () => {
    renderWithProviders(
      <QueryError error={new Error('Service Unavailable')} what="compliance deadlines" />,
    );

    expect(screen.getByText("Couldn't load compliance deadlines")).toBeInTheDocument();
    expect(screen.getByText('Service Unavailable')).toBeInTheDocument();
  });

  it('falls back to a generic message for a non-Error throw', () => {
    renderWithProviders(<QueryError error={{ status: 500 }} what="invoices" />);

    expect(screen.getByText('Something went wrong. Please try again.')).toBeInTheDocument();
  });

  it('calls onRetry when the retry button is clicked', async () => {
    const onRetry = vi.fn();
    renderWithProviders(<QueryError error={new Error('nope')} what="tasks" onRetry={onRetry} />);

    await userEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('hides the retry button when there is nothing to retry', () => {
    renderWithProviders(<QueryError error={new Error('nope')} what="tasks" />);

    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
  });
});
