import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/renderRoute';

function topBar() {
  return within(screen.getByRole('banner'));
}

describe('Top bar "Add transaction"', () => {
  it.each(['/', '/transactions'])('is offered on %s', (path) => {
    renderRoute(path);
    expect(topBar().getByRole('button', { name: 'Add transaction' })).toBeInTheDocument();
  });

  it.each(['/budgets', '/recurring', '/analytics', '/savings', '/settings'])(
    'is left to the page itself on %s',
    (path) => {
      renderRoute(path);
      expect(topBar().queryByRole('button', { name: 'Add transaction' })).not.toBeInTheDocument();
    },
  );
});
