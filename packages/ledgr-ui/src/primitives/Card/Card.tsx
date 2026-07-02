import { forwardRef } from 'react';
import type { HTMLAttributes, ReactNode } from 'react';
import styled, { css, keyframes } from 'styled-components';

export type CardVariant = 'default' | 'elevated' | 'glass' | 'outline' | 'ghost';
export type CardSize = 'sm' | 'md' | 'lg' | 'none';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Optional section heading rendered in the card header row. Accepts a plain
   *  string or a node (e.g. title text plus an inline count Badge). Note: this
   *  shadows the native HTML `title` (tooltip) attribute — Card intentionally
   *  omits that from its props since every use here means the visible heading. */
  title?: ReactNode;
  /** Optional subtitle rendered below the title (hidden below the sm breakpoint). */
  subtitle?: string;
  /** Icon rendered left of the title. */
  icon?: ReactNode;
  /** Action element (button/link/dropdown) rendered right of the title. */
  action?: ReactNode;
  variant?: CardVariant;
  /** Apply hover lift effect. */
  interactive?: boolean;
  /** Alias for interactive, kept for backwards compatibility. */
  hoverable?: boolean;
  /** Controls the internal padding only — not radius/shadow/border. */
  size?: CardSize;
  /** Remove padding so children can manage it (equivalent to size="none"). */
  noPadding?: boolean;
  /** Slide-up entrance animation. */
  fadeIn?: 'none' | 'up';
  /** Animation delay in ms (used with fadeIn="up"). */
  delay?: 0 | 100 | 200 | 300;
  /** Whether the card body should be scrollable. */
  scrollable?: boolean;
  /** Maximum height of the scrollable area (e.g. '400px', '50vh'). */
  maxHeight?: string;
}

const fadeInUp = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
`;

const SIZE_PADDING: Record<CardSize, ReturnType<typeof css>> = {
  sm: css`
    padding: 8px;
    padding-bottom: 6px;
    @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
      padding: 12px;
      padding-bottom: 8px;
    }
  `,
  md: css`
    padding: 12px;
    padding-bottom: 10px;
    @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
      padding: 16px;
      padding-bottom: 12px;
    }
  `,
  lg: css`
    padding: 12px;
    padding-bottom: 10px;
    @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
      padding: 24px;
      padding-bottom: 16px;
    }
  `,
  none: css`
    padding: 0;
    padding-bottom: 0;
  `,
};

const variantStyles = {
  default: css`
    background: ${({ theme }) => theme.color.card};
    border: 1px solid ${({ theme }) => theme.color.border};
    box-shadow: ${({ theme }) => theme.shadow.clay};
  `,
  elevated: css`
    background: ${({ theme }) => theme.color.card};
    border: 1px solid ${({ theme }) => theme.color.border};
    box-shadow: ${({ theme }) => theme.shadow.clay};
  `,
  glass: css`
    background: color-mix(in srgb, ${({ theme }) => theme.color.card} 70%, transparent);
    border: 1px solid color-mix(in srgb, ${({ theme }) => theme.color.border} 70%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: ${({ theme }) => theme.shadow.clay};
  `,
  outline: css`
    background: transparent;
    border: 1px solid ${({ theme }) => theme.color.border};
    box-shadow: ${({ theme }) => theme.shadow.claySunken};
  `,
  ghost: css`
    background: transparent;
    border: none;
    box-shadow: none;
  `,
};

const StyledCard = styled.div<{
  $variant: CardVariant;
  $interactive: boolean;
  $size: CardSize;
  $fadeIn: 'none' | 'up';
  $delay: number;
}>`
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.color.cardForeground};
  ${({ $size }) => SIZE_PADDING[$size]}
  ${({ $variant }) => variantStyles[$variant]}
  transition: box-shadow ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard},
              transform ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard},
              border-color ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};

  ${({ $interactive, theme }) => $interactive && css`
    cursor: pointer;
    &:hover {
      box-shadow: ${theme.shadow.clayActive};
      transform: translateY(1px);
      border-color: ${theme.color.accent}55;
    }
    &:focus-visible {
      outline: 2px solid ${theme.color.ring};
      outline-offset: 2px;
    }
  `}

  display: flex;
  flex-direction: column;
  overflow: hidden;

  ${({ $fadeIn, $delay }) => $fadeIn === 'up' && css`
    animation: ${fadeInUp} 0.35s cubic-bezier(0.16, 1, 0.3, 1) ${$delay}ms both;
  `}
`;

const ScrollableContent = styled.div<{ $maxHeight?: string }>`
  flex: 1;
  overflow-y: auto;
  min-height: 0;
  ${({ $maxHeight }) => $maxHeight && `max-height: ${$maxHeight};`}
  padding-right: 4px;
  &::-webkit-scrollbar { width: 6px; }
  &::-webkit-scrollbar-track { background: transparent; }
  &::-webkit-scrollbar-thumb { background: ${({ theme }) => theme.color.border}; border-radius: 4px; }
  &::-webkit-scrollbar-thumb:hover { background: ${({ theme }) => theme.color.mutedForeground}; }
`;

export const CardHeader = styled.div<{ $inset?: boolean }>`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  padding-bottom: ${({ theme }) => theme.spacing[2]};
  margin-bottom: ${({ theme }) => theme.spacing[3]};
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding-bottom: ${({ theme }) => theme.spacing[3]};
    margin-bottom: ${({ theme }) => theme.spacing[4]};
    gap: ${({ theme }) => theme.spacing[3]};
    align-items: center;
    flex-wrap: nowrap;
  }

  /* When the parent Card has no padding, the header needs its own horizontal
     inset so icon/title don't sit flush at the card edge. */
  ${({ $inset, theme }) => $inset && css`
    padding-top: ${theme.spacing[4]};
    padding-left: ${theme.spacing[5]};
    padding-right: ${theme.spacing[5]};
    margin-bottom: 0;
  `}
`;

export const TitleGroup = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};

  & svg {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    margin-top: 2px;
  }

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    align-items: center;
    & svg { margin-top: 0; }
  }
`;

export const CardTitle = styled.h3`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  line-height: ${({ theme }) => theme.typography.lineHeight.tight};
  color: ${({ theme }) => theme.color.foreground};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    font-size: ${({ theme }) => theme.typography.fontSize.lg};
  }
`;

export const CardSubtitle = styled.p`
  margin: 2px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  line-height: ${({ theme }) => theme.typography.lineHeight.tight};
  display: none;

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    display: block;
  }
`;

export const CardDescription = styled.p`
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0;
`;

export const CardContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

export const CardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing[2]};
  padding-top: ${({ theme }) => theme.spacing[4]};
  margin-top: ${({ theme }) => theme.spacing[4]};
`;

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  {
    title,
    subtitle,
    icon,
    action,
    variant = 'default',
    interactive = false,
    hoverable = false,
    size = 'lg',
    noPadding = false,
    fadeIn = 'none',
    delay = 0,
    scrollable = false,
    maxHeight,
    children,
    ...rest
  },
  ref,
) {
  const effectiveSize = noPadding ? 'none' : size;
  const isInteractive = interactive || hoverable;

  return (
    <StyledCard
      ref={ref}
      $variant={variant}
      $interactive={isInteractive}
      $size={effectiveSize}
      $fadeIn={fadeIn}
      $delay={delay}
      tabIndex={isInteractive ? 0 : undefined}
      {...rest}
    >
      {(title || subtitle || icon || action) && (
        <CardHeader $inset={effectiveSize === 'none'}>
          <TitleGroup>
            {icon}
            <div>
              {title && <CardTitle>{title}</CardTitle>}
              {subtitle && <CardSubtitle>{subtitle}</CardSubtitle>}
            </div>
          </TitleGroup>
          {action && <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>{action}</div>}
        </CardHeader>
      )}
      {scrollable ? (
        <ScrollableContent $maxHeight={maxHeight}>{children}</ScrollableContent>
      ) : (
        children
      )}
    </StyledCard>
  );
});
