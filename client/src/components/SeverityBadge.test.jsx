import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SeverityBadge from './SeverityBadge.jsx';

describe('SeverityBadge', () => {
  it.each([
    ['critical', 'CRIT'],
    ['warning', 'WARN'],
    ['info', 'INFO'],
  ])('renders %s as %s with its colour class', (severity, label) => {
    render(<SeverityBadge severity={severity} />);
    const badge = screen.getByText(label);
    expect(badge).toHaveClass('badge', `badge--${severity}`);
    expect(badge).toHaveAttribute('title', severity);
  });
});
