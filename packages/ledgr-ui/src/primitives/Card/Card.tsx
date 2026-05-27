import { forwardRef } from 'react';
import type { HTMLAttributes } from 'react';
import styled, { css } from 'styled-components';

export type CardVariant = 'default' | 'elevated' | 'outline' | 'ghost';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  /** Apply hover lift effect. */
  interactive?: boolean;
  /** Remove padding so children can manage it. */
  noPadding?: boolean;
}

const variantStyles = {
  default: css`
    background: ${({ theme }) => theme.color.card};
    border: 1px solid ${({ theme }) => theme.color.border};
    box-shadow: ${({ theme }) => theme.shadow.xs};
  `,
  elevated: css`
    background: ${({ theme }) => theme.color.card};
    border: 1px solid transparent;
    box-shadow: ${({ theme }) => theme.shadow.md};
  `,
  outline: css`
    background: transparent;
    border: 1px solid ${({ theme }) => theme.color.border};
    box-shadow: none;
  `,
  ghost: css`
    background: transparent;
    border: 1px solid transparent;
    box-shadow: none;
  `,
};

const StyledCard = styled.div<{
  $variant: CardVariant;
  $interactive: boolean;
  $noPadding: boolean;
}>`
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.color.cardForeground};
  ${({ $noPadding, theme }) => !$noPadding && css`padding: ${theme.spacing[5]};`}
  ${({ $variant }) => variantStyles[$variant]}
  transition: box-shadow ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard},
              transform ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard},
              border-color ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};

  ${({ $interactive, theme }) => $interactive && css`
    cursor: pointer;
    &:hover {
      box-shadow: ${theme.shadow.lg};
      transform: translateY(-1px);
      border-color: ${theme.color.primary}33;
    }
  `}
`;

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { variant = 'default', interactive = false, noPadding = false, ...rest },
  ref,
) {
  return (
    <StyledCard
      ref={ref}
      $variant={variant}
      $interactive={interactive}
      $noPadding={noPadding}
      {...rest}
    />
  );
});

/* Composable sub-parts */

export const CardHeader = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};
  padding-bottom: ${({ theme }) => theme.spacing[4]};
`;

export const CardTitle = styled.h3`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  line-height: ${({ theme }) => theme.typography.lineHeight.tight};
  margin: 0;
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
  border-top: 1px solid ${({ theme }) => theme.color.border};
`;
