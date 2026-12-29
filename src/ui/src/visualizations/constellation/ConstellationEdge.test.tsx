import { render, screen } from '@testing-library/react';
import { Position, ReactFlowProvider } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import { createVentasFixtureSchema } from '../../bridge/mockFixtures';
import { buildConstellationLayout } from './constellationLayout';
import { ConstellationEdge } from './ConstellationEdge';

describe('ConstellationEdge', () => {
  it('renders a perimeter-clipped quadratic Bezier path and micro-label on direct hover', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const consolidatedEdge = layout.edges.find(
      (edge) => edge.source === 'main.pedidos' && edge.target === 'main.direcciones',
    )!;

    render(
      <ReactFlowProvider>
        <svg>
          <ConstellationEdge
            id={consolidatedEdge.id}
            source={consolidatedEdge.source}
            target={consolidatedEdge.target}
            sourceX={0}
            sourceY={0}
            targetX={200}
            targetY={0}
            sourcePosition={Position.Bottom}
            targetPosition={Position.Top}
            data={{
              edgeModel: consolidatedEdge,
              sourceRadius: 44,
              targetRadius: 28,
              isActive: true,
              isDirectHover: true,
              isDimmed: false,
            }}
          />
        </svg>
      </ReactFlowProvider>,
    );

    const path = screen.getByTestId('constellation-edge');
    expect(path).toHaveAttribute('data-active', 'true');
    expect(path).toHaveAttribute('data-self-loop', 'false');
    expect(path).toHaveAttribute('data-relation-count', '2');
    const d = path.getAttribute('d') ?? '';
    expect(d).toMatch(/^M 45 0 Q /);
    expect(d).toMatch(/ 171 0$/);
    expect(document.querySelector('.react-flow__edge-interaction')).not.toBeNull();
  });

  it('renders an external cubic Bezier loop for self-referencing foreign keys', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const selfLoopEdge = layout.edges.find((edge) => edge.isSelfLoop)!;

    render(
      <ReactFlowProvider>
        <svg>
          <ConstellationEdge
            id={selfLoopEdge.id}
            source={selfLoopEdge.source}
            target={selfLoopEdge.target}
            sourceX={100}
            sourceY={100}
            targetX={100}
            targetY={100}
            sourcePosition={Position.Bottom}
            targetPosition={Position.Top}
            data={{
              edgeModel: selfLoopEdge,
              sourceRadius: 24,
              targetRadius: 24,
              isActive: false,
              isDirectHover: false,
              isDimmed: false,
            }}
          />
        </svg>
      </ReactFlowProvider>,
    );

    const path = screen.getByTestId('constellation-edge');
    expect(path).toHaveAttribute('data-self-loop', 'true');
    expect(path.getAttribute('d')).toContain(' C ');
  });

  it('produces valid non-NaN SVG paths on degenerate overlap and close-distance endpoints', () => {
    const layout = buildConstellationLayout(createVentasFixtureSchema());
    const normalEdge = layout.edges.find((edge) => !edge.isSelfLoop)!;

    const { unmount } = render(
      <ReactFlowProvider>
        <svg>
          <ConstellationEdge
            id={normalEdge.id}
            source={normalEdge.source}
            target={normalEdge.target}
            sourceX={120}
            sourceY={80}
            targetX={120}
            targetY={80}
            sourcePosition={Position.Bottom}
            targetPosition={Position.Top}
            data={{
              edgeModel: normalEdge,
              sourceRadius: 44,
              targetRadius: 28,
              isActive: false,
              isDirectHover: false,
              isDimmed: false,
            }}
          />
        </svg>
      </ReactFlowProvider>,
    );

    const overlapD = screen.getByTestId('constellation-edge').getAttribute('d') ?? '';
    expect(overlapD).toBe('M 120 80 L 120 80');
    expect(overlapD).not.toContain('NaN');
    expect(overlapD).not.toContain('Infinity');
    unmount();

    render(
      <ReactFlowProvider>
        <svg>
          <ConstellationEdge
            id={normalEdge.id}
            source={normalEdge.source}
            target={normalEdge.target}
            sourceX={0}
            sourceY={0}
            targetX={30}
            targetY={0}
            sourcePosition={Position.Bottom}
            targetPosition={Position.Top}
            data={{
              edgeModel: normalEdge,
              sourceRadius: 44,
              targetRadius: 28,
              isActive: false,
              isDirectHover: false,
              isDimmed: false,
            }}
          />
        </svg>
      </ReactFlowProvider>,
    );

    const closeD = screen.getByTestId('constellation-edge').getAttribute('d') ?? '';
    expect(closeD).toMatch(/^M 0 0 Q /);
    expect(closeD).toMatch(/ 30 0$/);
    expect(closeD).not.toContain('NaN');
    expect(closeD).not.toContain('Infinity');
  });
});
