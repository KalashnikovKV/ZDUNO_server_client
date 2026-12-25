import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CellScale } from '../src/ui/CellScale';
import { OfficeBox } from '../src/ui/OfficeBox';

function fills(percent: number | null) {
  const { container, unmount } = render(<CellScale percent={percent} />);
  const cells = [...container.querySelectorAll('.cell-scale > span')].map(
    (cell) => cell.getAttribute('data-fill') ?? 'empty',
  );
  unmount();
  return {
    full: cells.filter((fill) => fill === 'full').length,
    half: cells.filter((fill) => fill === 'half').length,
    total: cells.length,
  };
}

describe('the cell scale', () => {
  it('fills ten cells by share, half a cell at a time', () => {
    expect(fills(null)).toEqual({ full: 0, half: 0, total: 10 });
    expect(fills(0)).toEqual({ full: 0, half: 0, total: 10 });
    expect(fills(50)).toEqual({ full: 5, half: 0, total: 10 });
    expect(fills(67)).toEqual({ full: 6, half: 1, total: 10 });
    expect(fills(100)).toEqual({ full: 10, half: 0, total: 10 });
  });

  it('keeps a small share visible and a near-full one short of full', () => {
    expect(fills(1)).toEqual({ full: 0, half: 1, total: 10 });
    expect(fills(99)).toEqual({ full: 9, half: 1, total: 10 });
  });

  it('is one named image with a label and hidden without one', () => {
    const { container } = render(
      <>
        <CellScale percent={40} label="40% correct of 5 answers" />
        <CellScale percent={40} />
      </>,
    );
    expect(screen.getByRole('img', { name: '40% correct of 5 answers' })).toBeInTheDocument();
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(container.querySelectorAll('.cell-scale')[1]).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('the office box', () => {
  it('reads each figure under its label and marks the main and flagged ones', () => {
    render(
      <OfficeBox
        figures={[
          { label: 'Questions', value: 4, main: true },
          { label: 'Unfinished', value: 0, flag: false },
          { label: 'Points', value: 7 },
        ]}
      />,
    );
    const box = screen.getByRole('table', { name: 'For office use' });
    expect(box).toHaveClass('office-box');
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Questions',
      'Unfinished',
      'Points',
    ]);
    const cells = screen.getAllByRole('cell');
    expect(cells.map((td) => td.textContent)).toEqual(['4', '0', '7']);
    expect(cells[0]).toHaveAttribute('data-main');
    expect(cells[1]).not.toHaveAttribute('data-flag');
  });
});
