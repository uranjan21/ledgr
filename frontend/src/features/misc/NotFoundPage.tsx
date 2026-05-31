import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Button, EmptyState } from '@ledgr/ui';
import { Compass } from 'lucide-react';

const Shell = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 60vh;
  padding: ${({ theme }) => theme.spacing[6]};
`;

/** Catch-all 404 — shown for any unmatched route. */
export function NotFoundPage() {
  return (
    <Shell>
      <EmptyState
        icon={<Compass />}
        title="Page not found"
        description="That page doesn't exist or may have moved. Let's get you back on track."
        action={
          <Link to="/">
            <Button>Back to dashboard</Button>
          </Link>
        }
      />
    </Shell>
  );
}
