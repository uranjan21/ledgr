import { createElement, isValidElement } from 'react'
import type { ComponentType, ReactNode } from 'react'
import styled from 'styled-components'
import { Card } from '../primitives/Card/Card'

type LucideIcon = ComponentType<{ size?: number | string; className?: string }>

// Inline SVG (no lucide-react dependency in this package — consuming apps
// bring their own icons; see Select.tsx's chevron for the same convention).
function ArrowUp() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  );
}
function ArrowDown() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14M19 12l-7 7-7-7" />
    </svg>
  );
}

export interface KpiCardProps {
  label: string
  value: React.ReactNode
  /** Optional icon rendered in the card header next to the label. Accepts a Lucide icon component or any ReactNode. */
  icon?: LucideIcon | ReactNode
  /** Optional one-line subtitle rendered below the label. Overrides the default "Compared to last month" footer when set. */
  sub?: string
  /** Right-aligned header action (e.g. a small Badge or filter). */
  action?: ReactNode
  /** @deprecated retained for backwards-compat — no-op. Use theme to control accent. */
  color?: string
  trend?: { value: number; direction: 'up' | 'down' }
  loading?: boolean
  className?: string
}

const Value = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: 12px;
  font-weight: 800;
  color: ${({ theme }) => theme.color.foreground};
  font-variant-numeric: tabular-nums;
  margin-bottom: 8px;

  @media (min-width: 640px) {
    font-size: 28px;
    margin-bottom: 16px;
  }
`

const Skeleton = styled.div`
  height: 18px;
  width: 60px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.muted};
  margin-bottom: 8px;

  @media (min-width: 640px) {
    height: 32px;
    width: 120px;
    margin-bottom: 16px;
  }
`

const FooterRow = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;

  @media (min-width: 640px) {
    gap: 8px;
  }
`

const TrendPill = styled.div<{ $up: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 4px;
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: 9px;
  font-weight: 600;
  background: ${({ theme, $up }) => ($up ? theme.color.success : theme.color.destructive) + '1A'};
  color: ${({ theme, $up }) => ($up ? theme.color.success : theme.color.destructive)};

  & svg {
    width: 10px;
    height: 10px;
  }

  @media (min-width: 640px) {
    padding: 4px 8px;
    font-size: 11px;
    & svg {
      width: 12px;
      height: 12px;
    }
  }
`

export const KpiGrid = styled.div<{ $cols?: number }>`
  display: flex;
  overflow-x: auto;
  gap: 8px;
  padding-bottom: 4px;
  margin-bottom: 8px;

  scrollbar-width: none;
  -ms-overflow-style: none;
  &::-webkit-scrollbar { display: none; }

  > * {
    flex: 0 0 auto;
    min-width: 140px;
  }

  @media (min-width: 640px) {
    display: grid;
    grid-template-columns: repeat(${({ $cols }) => $cols || 4}, minmax(0, 1fr));
    gap: 12px;
    padding-bottom: 0;

    > * { min-width: 0; }
  }
`

function renderIcon(icon: KpiCardProps['icon']): ReactNode {
  if (!icon) return null
  // Already a React element (e.g. <Scale size={16} />) — pass through.
  if (isValidElement(icon)) return icon
  // Component reference (function or forwardRef object, e.g. lucide-react icons) — instantiate.
  if (typeof icon === 'function' || (typeof icon === 'object' && icon !== null && '$$typeof' in icon)) {
    return createElement(icon as ComponentType<{ size?: number | string }>, { size: 16 })
  }
  return icon as ReactNode
}

export function KpiCard({ label, value, icon, action, trend, loading, className }: KpiCardProps) {
  return (
    <Card
      size="lg"
      className={className}
      title={label}
      icon={renderIcon(icon)}
      action={action}
      style={{ height: '100%' }}
    >
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
        {loading ? <Skeleton /> : <Value>{value}</Value>}
      </div>
      {trend && (
        <FooterRow>
          <TrendPill $up={trend.direction === 'up'}>
            {trend.direction === 'up' ? <ArrowUp /> : <ArrowDown />}
            {Math.abs(trend.value)}%
          </TrendPill>
        </FooterRow>
      )}
    </Card>
  )
}
