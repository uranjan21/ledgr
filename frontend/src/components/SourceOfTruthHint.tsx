/**
 * SourceOfTruthHint — a small, consistent "this status is managed elsewhere" marker.
 *
 * Part of the app-wide Single-Source-of-Truth model: every status is *edited* on
 * exactly one screen (its owner) and shown read-only everywhere else. Mirror
 * screens render this chip so users always know where to go to change a value.
 */
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { ArrowUpRight } from 'lucide-react';

const Hint = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[1]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
  text-decoration: none;
  white-space: nowrap;
  border-radius: ${({ theme }) => theme.radii.full};
  transition: color ${({ theme }) => theme.motion.duration.fast} ease;

  svg {
    width: 13px;
    height: 13px;
    flex-shrink: 0;
  }

  &:hover,
  &:focus-visible {
    color: ${({ theme }) => theme.color.primary};
    text-decoration: underline;
  }
`;

interface Props {
  /** Where the value is actually edited, e.g. "Filing", "Billing". */
  owner: string;
  /** Route to the owner screen, e.g. "/filing". */
  to: string;
  /** Optional override of the default "Managed in {owner} →" label. */
  label?: string;
  className?: string;
}

export function SourceOfTruthHint({ owner, to, label, className }: Props) {
  return (
    <Hint to={to} className={className} title={`This status is managed in ${owner}`}>
      {label ?? `Manage in ${owner}`}
      <ArrowUpRight aria-hidden />
    </Hint>
  );
}
