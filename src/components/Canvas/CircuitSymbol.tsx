import React from 'react';
import {
  type CircuitComponent,
  getComponentLocalPins,
} from '../../types/circuit';
import type { BranchResult } from '../../types/analysis';
import { cAbs, cArgDeg, cIsReal, fmtNumPlain, fmtDeg } from '../../engine/complex';
import { formatEngValue, formatSourceFormula } from '../../engine/circuit/probe';
import { evalSimpleExprToReal } from '../../engine/math/evaluator';

interface CircuitSymbolProps {
  comp: CircuitComponent;
  selected: boolean;
  hovered: boolean;
  highlightedMesh?: boolean;
  showAnnotations: boolean;
  /** Always show component values & meter readings independently of live current/node annotations */
  showValues?: boolean;
  /** True when user is in Wire tool or drawing a wire -> makes all pins clearly visible */
  wiringMode?: boolean;
  /** Set of "compId:pinIdx" for unconnected pins to hint visually */
  openPinKeys?: Set<string>;
  /** Evaluated worksheet variables for displaying resolved values like R1 -> 2 Ω */
  mathRealEnv?: Record<string, number>;
  branchResult?: BranchResult;
  simMode: 'dc' | 'ac' | 'multi_freq';
  hasDot?: 0 | 1 | null;
  isSensedControl?: 'voltage' | 'current' | null;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPinPointerDown?: (pinIdx: number, e: React.PointerEvent) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onToggleSwitch?: (e: React.MouseEvent) => void;
  onDoubleClickEdit?: (e: React.MouseEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  ghost?: boolean;
  /** Radius of the invisible pin hit target (larger on touch screens). */
  pinHitRadius?: number;
}

function formatLiveReading(br: BranchResult | undefined, mode: 'dc' | 'ac' | 'multi_freq', kind: string): string {
  if (!br) return '';
  if (kind === 'voltmeter') {
    if (mode === 'dc' || cIsReal(br.voltage, 1e-6)) return `${fmtNumPlain(br.voltage.re, 4)} V`;
    return `${fmtNumPlain(cAbs(br.voltage), 3)}∠${fmtDeg(cArgDeg(br.voltage), 1)}° V`;
  }
  if (kind === 'ammeter') {
    if (mode === 'dc' || cIsReal(br.current, 1e-6)) return `${fmtNumPlain(br.current.re, 4)} A`;
    return `${fmtNumPlain(cAbs(br.current), 3)}∠${fmtDeg(cArgDeg(br.current), 1)}° A`;
  }
  return '';
}

export const CircuitSymbol: React.FC<CircuitSymbolProps> = React.memo(
  ({
    comp,
    selected,
    hovered,
    highlightedMesh,
    showAnnotations,
    showValues,
    wiringMode = false,
    openPinKeys,
    mathRealEnv,
    branchResult,
    simMode,
    hasDot,
    isSensedControl,
    onPointerDown,
    onPinPointerDown,
    onMouseEnter,
    onMouseLeave,
    onToggleSwitch,
    onDoubleClickEdit,
    onContextMenu,
    ghost = false,
    pinHitRadius = 8,
  }) => {
    const stroke = selected
      ? 'var(--accent)'
      : highlightedMesh
        ? 'var(--teal)'
        : 'var(--ink)';
    const sw = selected || highlightedMesh ? 2.1 : 1.7;
    const pins = getComponentLocalPins(comp.kind);

    const isVertical = comp.rotation === 90 || comp.rotation === 270;
    const shouldShowValue = !ghost && (showValues ?? showAnnotations);

    const formatPassiveSub = (unit: 'Ω' | 'H' | 'F'): string => {
      const expr = comp.valueExpr.trim();
      if (!expr) return '';
      // If valueExpr references a worksheet variable (e.g. "R1", "C", "2*R"), show resolved SI value clearly
      const hasVar = /[A-Za-z_]/.test(expr) && !/^[+-]?\d+(?:[.,]\d+)?\s*[pnuµμmkMG]?$/.test(expr);
      if (hasVar && mathRealEnv) {
        const num = evalSimpleExprToReal(expr, mathRealEnv);
        if (num !== null) {
          const eng = formatEngValue(num, unit);
          if (expr === comp.label) return eng;
          return `${expr.replace(/\*/g, '')} (${eng})`;
        }
      }
      if (unit === 'Ω') {
        return `${expr}${/\bR\b/.test(expr) || /[Ω]|ohm/i.test(expr) ? '' : ' Ω'}`;
      }
      return `${expr}${new RegExp(`${unit}$`).test(expr) ? '' : ` ${unit}`}`;
    };

    const valueSub = !shouldShowValue
      ? ''
      : (() => {
          if (comp.kind === 'resistor') return formatPassiveSub('Ω');
          if (comp.kind === 'inductor') return formatPassiveSub('H');
          if (comp.kind === 'capacitor') return formatPassiveSub('F');
          if (comp.kind === 'voltage_source' || comp.kind === 'current_source') return formatSourceFormula(comp);
          if (['vcvs', 'vccs', 'ccvs', 'cccs'].includes(comp.kind)) {
            const sym = comp.kind === 'vcvs' || comp.kind === 'vccs' ? 'u' : 'i';
            return `${comp.valueExpr}·${sym}(${comp.controlRef || '?'})`;
          }
          if (comp.kind === 'switch_spst') {
            if (comp.switchMode === 'open_at_t0') return 't=0 ↑';
            if (comp.switchMode === 'close_at_t0') return 't=0 ↓';
            return comp.switchMode === 'open' ? 'otwarty' : 'zamknięty';
          }
          if (comp.kind === 'switch_spdt') {
            if (comp.spdtMode === '1_to_2_at_t0') return '1→2 (t=0)';
            if (comp.spdtMode === '2_to_1_at_t0') return '2→1 (t=0)';
            return comp.spdtMode === 'pos1' ? 'poz. 1' : 'poz. 2';
          }
          if (comp.kind === 'voltmeter' || comp.kind === 'ammeter') {
            return formatLiveReading(branchResult, simMode, comp.kind);
          }
          return '';
        })();

    // Clean upright label offset in world space (never overlaps symbol geometry!)
    let labelDx = 0;
    let labelDy = -22;
    let labelAnchor: 'middle' | 'start' | 'end' = 'middle';
    const hasSub = Boolean(valueSub);
    if (comp.kind === 'ground') {
      labelDy = 24;
    } else if (comp.kind === 'terminal') {
      labelDx = comp.rotation === 180 ? -14 : 14;
      labelDy = 4;
      labelAnchor = comp.rotation === 180 ? 'end' : 'start';
    } else if (isVertical) {
      labelDx = comp.kind === 'resistor' ? 16 : 23;
      labelDy = hasSub ? -2 : 4;
      labelAnchor = 'start';
    } else {
      labelDx = 0;
      const baseClear =
        comp.kind === 'resistor'
          ? -14
          : comp.kind === 'switch_spdt'
            ? -26
            : comp.kind === 'capacitor'
              ? -20
              : comp.kind === 'inductor'
                ? -22
                : -23;
      labelDy = hasSub ? baseClear - 12 : baseClear;
      labelAnchor = 'middle';
    }

    // Render body geometry in local coordinates (centered at 0,0, horizontal -40..+40)
    const renderBody = () => {
      switch (comp.kind) {
        case 'resistor':
          return (
            <>
              <line x1={-40} y1={0} x2={-18} y2={0} stroke={stroke} strokeWidth={sw} />
              <rect
                x={-18}
                y={-7}
                width={36}
                height={14}
                fill="var(--bg-canvas)"
                stroke={stroke}
                strokeWidth={sw}
                rx={1}
              />
              <line x1={18} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
            </>
          );

        case 'inductor':
          return (
            <>
              <line x1={-40} y1={0} x2={-24} y2={0} stroke={stroke} strokeWidth={sw} />
              <path
                d="M -24 0 A 6 7 0 0 1 -12 0 A 6 7 0 0 1 0 0 A 6 7 0 0 1 12 0 A 6 7 0 0 1 24 0"
                fill="none"
                stroke={stroke}
                strokeWidth={sw}
              />
              <line x1={24} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
              {hasDot !== undefined && hasDot !== null && (
                <circle
                  cx={hasDot === 0 ? -22 : 22}
                  cy={-11}
                  r={2.8}
                  fill={stroke}
                />
              )}
            </>
          );

        case 'capacitor':
          return (
            <>
              <line x1={-40} y1={0} x2={-4} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={-4} y1={-13} x2={-4} y2={13} stroke={stroke} strokeWidth={sw + 0.5} />
              <line x1={4} y1={-13} x2={4} y2={13} stroke={stroke} strokeWidth={sw + 0.5} />
              <line x1={4} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
            </>
          );

        case 'voltage_source':
          return (
            <>
              <line x1={-40} y1={0} x2={-16} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={16} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
              <circle cx={0} cy={0} r={16} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={sw} />
              {/* IEC / Polish arrow pointing from pin0 (-) to pin1 (+) */}
              <line x1={-9} y1={0} x2={8} y2={0} stroke={stroke} strokeWidth={1.6} />
              <polyline points="3,-4.5 9,0 3,4.5" fill="none" stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" />
            </>
          );

        case 'current_source':
          return (
            <>
              <line x1={-40} y1={0} x2={-17} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={17} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
              {/* Concentric double circle (Polish IEC current source) */}
              <circle cx={0} cy={0} r={17} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={sw} />
              <circle cx={0} cy={0} r={13} fill="none" stroke={stroke} strokeWidth={1.25} />
              <line x1={-8} y1={0} x2={7} y2={0} stroke={stroke} strokeWidth={1.6} />
              <polyline points="2.5,-4 8,0 2.5,4" fill="none" stroke={stroke} strokeWidth={1.6} strokeLinejoin="round" />
            </>
          );

        case 'vcvs':
        case 'ccvs':
          return (
            <>
              <line x1={-40} y1={0} x2={-18} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={18} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
              <polygon
                points="-18,0 0,-18 18,0 0,18"
                fill="var(--bg-canvas)"
                stroke={stroke}
                strokeWidth={sw}
                strokeLinejoin="round"
              />
              <line x1={-8} y1={0} x2={7} y2={0} stroke={stroke} strokeWidth={1.5} />
              <polyline points="2.5,-4 8,0 2.5,4" fill="none" stroke={stroke} strokeWidth={1.5} />
            </>
          );

        case 'vccs':
        case 'cccs':
          return (
            <>
              <line x1={-40} y1={0} x2={-18} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={18} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
              <polygon
                points="-18,0 0,-18 18,0 0,18"
                fill="var(--bg-canvas)"
                stroke={stroke}
                strokeWidth={sw}
                strokeLinejoin="round"
              />
              <polygon
                points="-13.5,0 0,-13.5 13.5,0 0,13.5"
                fill="none"
                stroke={stroke}
                strokeWidth={1.0}
                strokeLinejoin="round"
              />
              <line x1={-7} y1={0} x2={6} y2={0} stroke={stroke} strokeWidth={1.5} />
              <polyline points="2,-3.5 7,0 2,3.5" fill="none" stroke={stroke} strokeWidth={1.5} />
            </>
          );

        case 'switch_spst': {
          const isOpenVisual = comp.switchMode === 'open' || comp.switchMode === 'open_at_t0';
          return (
            <>
              <line x1={-40} y1={0} x2={-16} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={16} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
              <circle cx={-16} cy={0} r={3} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={1.5} />
              <circle cx={16} cy={0} r={3} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={1.5} />
              <line
                x1={-13}
                y1={-1}
                x2={isOpenVisual ? 12 : 14}
                y2={isOpenVisual ? -14 : 0}
                stroke={stroke}
                strokeWidth={sw + 0.2}
                strokeLinecap="round"
              />
              {(comp.switchMode === 'open_at_t0' || comp.switchMode === 'close_at_t0') && (
                <path
                  d={comp.switchMode === 'open_at_t0' ? 'M 6 -2 Q 11 -9 6 -16' : 'M 8 -15 Q 12 -8 6 -2'}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={1.2}
                  strokeDasharray="2 1.5"
                />
              )}
            </>
          );
        }

        case 'switch_spdt': {
          const toPos2 = comp.spdtMode === 'pos2' || comp.spdtMode === '1_to_2_at_t0';
          return (
            <>
              <line x1={-40} y1={0} x2={-16} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={16} y1={-20} x2={40} y2={-20} stroke={stroke} strokeWidth={sw} />
              <line x1={16} y1={20} x2={40} y2={20} stroke={stroke} strokeWidth={sw} />
              <circle cx={-16} cy={0} r={3} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={1.5} />
              <circle cx={16} cy={-20} r={3} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={1.5} />
              <circle cx={16} cy={20} r={3} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={1.5} />
              <line
                x1={-13}
                y1={0}
                x2={14}
                y2={toPos2 ? 18 : -18}
                stroke={stroke}
                strokeWidth={sw + 0.2}
                strokeLinecap="round"
              />
              {(comp.spdtMode === '1_to_2_at_t0' || comp.spdtMode === '2_to_1_at_t0') && (
                <path
                  d="M 4 -10 Q 10 0 4 10"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={1.2}
                  strokeDasharray="2 1.5"
                />
              )}
            </>
          );
        }

        case 'ground':
          return (
            <>
              <line x1={0} y1={-20} x2={0} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={-12} y1={0} x2={12} y2={0} stroke={stroke} strokeWidth={sw + 0.2} />
              <line x1={-7.5} y1={5} x2={7.5} y2={5} stroke={stroke} strokeWidth={sw} />
              <line x1={-3} y1={10} x2={3} y2={10} stroke={stroke} strokeWidth={sw} />
            </>
          );

        case 'terminal':
          return (
            <>
              <line x1={-20} y1={0} x2={-5} y2={0} stroke={stroke} strokeWidth={sw} />
              <circle cx={0} cy={0} r={4.8} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={sw} />
            </>
          );

        case 'voltmeter':
        case 'ammeter':
          return (
            <>
              <line x1={-40} y1={0} x2={-15} y2={0} stroke={stroke} strokeWidth={sw} />
              <line x1={15} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={sw} />
              <circle cx={0} cy={0} r={15} fill="var(--bg-canvas)" stroke={stroke} strokeWidth={sw} />
              <g transform={`rotate(${-comp.rotation})`}>
                <text
                  x={0}
                  y={4.5}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill={stroke}
                >
                  {comp.kind === 'voltmeter' ? 'V' : 'A'}
                </text>
              </g>
            </>
          );
      }
    };

    // Tiny live current arrow + readout when annotations enabled
    const renderLiveAnnotation = () => {
      if (!showAnnotations || ghost || !branchResult) return null;
      if (!['resistor', 'inductor', 'capacitor'].includes(comp.kind)) return null;
      const magI = cAbs(branchResult.current);
      if (magI < 1e-9) return null;

      // Determine direction of arrow along component axis (pin0 -> pin1 if DC positive, else flip)
      const dir = simMode === 'dc' && branchResult.current.re < 0 ? -1 : 1;
      const iText =
        simMode === 'dc'
          ? `${fmtNumPlain(Math.abs(branchResult.current.re), 3)} A`
          : `${fmtNumPlain(magI, 3)}∠${fmtDeg(cArgDeg(branchResult.current), 0)}° A`;

      return (
        <g pointerEvents="none">
          {/* Small current arrowhead on lead */}
          <g transform={`rotate(${comp.rotation})`}>
            <polyline
              points={dir === 1 ? '25,-3.5 31,0 25,3.5' : '31,-3.5 25,0 31,3.5'}
              fill="none"
              stroke="var(--danger)"
              strokeWidth={1.4}
              strokeLinejoin="round"
            />
          </g>
          <text
            x={isVertical ? -22 : 0}
            y={isVertical ? 4 : 25}
            textAnchor={isVertical ? 'end' : 'middle'}
            fontSize="10"
            fontFamily="var(--font-mono)"
            fill="var(--danger)"
          >
            {iText}
          </text>
        </g>
      );
    };

    return (
      <g
        transform={`translate(${comp.x}, ${comp.y})`}
        opacity={ghost ? 0.55 : 1}
        style={{ cursor: ghost ? 'none' : wiringMode ? 'crosshair' : 'move' }}
        onPointerDown={onPointerDown}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onContextMenu={onContextMenu}
        onDoubleClick={(e) => {
          if (comp.kind === 'switch_spst' || comp.kind === 'switch_spdt') {
            onToggleSwitch?.(e);
          }
          onDoubleClickEdit?.(e);
        }}
      >
        {/* Invisible hit box for easy selection */}
        {!ghost && (
          <rect
            x={comp.kind === 'ground' || comp.kind === 'terminal' ? -18 : -34}
            y={comp.kind === 'ground' || comp.kind === 'terminal' ? -18 : -20}
            width={comp.kind === 'ground' || comp.kind === 'terminal' ? 36 : 68}
            height={comp.kind === 'ground' || comp.kind === 'terminal' ? 36 : 40}
            transform={`rotate(${comp.rotation})`}
            fill="transparent"
          />
        )}

        {/* Hover highlight outline */}
        {hovered && !selected && !ghost && (
          <rect
            x={comp.kind === 'ground' || comp.kind === 'terminal' ? -16 : -35}
            y={comp.kind === 'ground' || comp.kind === 'terminal' ? -16 : -20}
            width={comp.kind === 'ground' || comp.kind === 'terminal' ? 32 : 70}
            height={comp.kind === 'ground' || comp.kind === 'terminal' ? 32 : 40}
            rx={5}
            transform={`rotate(${comp.rotation})`}
            fill="var(--accent-soft)"
            stroke="none"
            pointerEvents="none"
          />
        )}

        {/* Selection highlight outline */}
        {selected && !ghost && (
          <rect
            x={comp.kind === 'ground' || comp.kind === 'terminal' ? -16 : -36}
            y={comp.kind === 'ground' || comp.kind === 'terminal' ? -16 : -21}
            width={comp.kind === 'ground' || comp.kind === 'terminal' ? 32 : 72}
            height={comp.kind === 'ground' || comp.kind === 'terminal' ? 32 : 42}
            rx={4}
            transform={`rotate(${comp.rotation})`}
            fill="var(--accent-soft)"
            stroke="var(--accent)"
            strokeWidth={1}
            strokeDasharray="3 2"
            pointerEvents="none"
          />
        )}

        {/* Rotated symbol geometry */}
        <g transform={`rotate(${comp.rotation})`}>
          {renderBody()}

          {/* Sensed reference arrow if a dependent source references this element */}
          {isSensedControl === 'current' && (
            <g pointerEvents="none">
              <polyline points="-33,-3.5 -27,0 -33,3.5" fill="none" stroke="var(--amber)" strokeWidth={1.6} />
            </g>
          )}
          {isSensedControl === 'voltage' && (
            <g pointerEvents="none">
              <line x1={-16} y1={-14} x2={16} y2={-14} stroke="var(--amber)" strokeWidth={1.2} />
              <polyline points="-11,-17 -16,-14 -11,-11" fill="none" stroke="var(--amber)" strokeWidth={1.2} />
            </g>
          )}

          {/* Interactive pin targets (visible on hover, selection, wiring mode, or when floating/unconnected) */}
          {!ghost &&
            pins.map((p) => {
              const isOpen = openPinKeys?.has(`${comp.id}:${p.index}`) ?? false;
              const showPinDot = hovered || selected || wiringMode || isOpen;
              const pinStroke = wiringMode || hovered || selected ? 'var(--accent)' : 'var(--amber)';
              return (
                <g
                  key={p.index}
                  transform={`translate(${p.dx}, ${p.dy})`}
                  style={{ cursor: 'crosshair' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onPinPointerDown?.(p.index, e);
                  }}
                >
                  <circle r={pinHitRadius} fill="transparent" />
                  {showPinDot && (
                    <circle
                      r={wiringMode ? 3.8 : 3.2}
                      fill="var(--bg-canvas)"
                      stroke={pinStroke}
                      strokeWidth={wiringMode ? 1.8 : 1.5}
                    />
                  )}
                </g>
              );
            })}
        </g>

        {/* Upright Component Label + Value */}
        {comp.kind !== 'ground' && (
          <g pointerEvents="none">
            <text
              x={labelDx}
              y={labelDy}
              textAnchor={labelAnchor}
              fontSize="12"
              fontWeight="600"
              fontFamily="var(--font-sans)"
              fill={selected ? 'var(--accent)' : 'var(--ink)'}
            >
              {comp.label}
            </text>
            {valueSub && (
              <text
                x={labelDx}
                y={labelDy + 13}
                textAnchor={labelAnchor}
                fontSize="10.5"
                fontWeight={comp.kind === 'voltmeter' || comp.kind === 'ammeter' ? '600' : '400'}
                fontFamily="var(--font-mono)"
                fill={
                  comp.kind === 'voltmeter' || comp.kind === 'ammeter'
                    ? 'var(--accent)'
                    : 'var(--ink-muted)'
                }
              >
                {valueSub.length > 26 ? `${valueSub.slice(0, 25)}…` : valueSub}
              </text>
            )}
          </g>
        )}

        {/* Live current / meter annotation */}
        {renderLiveAnnotation()}
      </g>
    );
  }
);
