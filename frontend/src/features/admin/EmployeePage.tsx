/**
 * EmployeePage — fully migrated to @ledgr/ui.
 */
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import { Card, CardHeader, CardTitle, Avatar, Badge, EmptyState, Skeleton, Stack, StatCard } from '@ledgr/ui';
import { CheckSquare, Clock, ChevronLeft } from 'lucide-react';
import { api } from '@/api/client';
import { QueryError } from '@/components/QueryError';

interface EmployeeStats {
  user: { id: string; name: string; email: string; role: string };
  tasks_done: number;
  tasks_pending: number;
  recent_activity: Array<{ summary: string; type: string; created_at: string }>;
}

const ROLE_TONE: Record<string, 'accent' | 'info' | 'neutral'> = {
  owner: 'accent', maintainer: 'info', staff: 'neutral',
};

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
  padding: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[6]};
  }
`;

const BackLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
  text-decoration: none;
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 16px; height: 16px; }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  margin: 0;
`;

const StatGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const ActivityRow = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

export function EmployeePage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, isError, error, refetch } = useQuery<EmployeeStats>({
    queryKey: ['employee-stats', id],
    queryFn: () => api.get(`/admin/staff/${id}/stats`),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <Shell>
        <Skeleton height={80} />
        <StatGrid>{[1, 2].map(i => <Skeleton key={i} height={96} />)}</StatGrid>
      </Shell>
    );
  }
  // A failed request is not the same as "no such employee" — don't tell the
  // user the record was removed when we simply couldn't load it.
  if (isError) {
    return <Shell><QueryError error={error} onRetry={refetch} what="this employee" /></Shell>;
  }
  if (!data) {
    return <Shell><EmptyState title="Employee not found" description="This staff member may have been removed." /></Shell>;
  }

  const { user } = data;

  return (
    <Shell>
      <BackLink to="/admin"><ChevronLeft />Back to Admin</BackLink>

      <Header>
        <Avatar name={user.name} size="xl" />
        <div>
          <Title>{user.name}</Title>
          <Stack direction="row" align="center" gap={2} style={{ marginTop: 4 }}>
            <span style={{ fontSize: 14, color: 'var(--ledgr-muted, #6b7280)' }}>{user.email}</span>
            <Badge tone={ROLE_TONE[user.role] ?? 'neutral'} size="sm">{user.role}</Badge>
          </Stack>
        </div>
      </Header>

      <StatGrid>
        <StatCard label="Tasks Completed" value={data.tasks_done}    icon={<CheckSquare />} tone="success" />
        <StatCard label="Tasks Pending"   value={data.tasks_pending} icon={<Clock />}       tone="warning" />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle style={{ fontSize: 14 }}>
            <Stack direction="row" align="center" gap={2}><Clock style={{ width: 16, height: 16 }} />Recent Firm Activity</Stack>
          </CardTitle>
        </CardHeader>
        {data.recent_activity.length === 0 ? (
          <EmptyState icon={<Clock />} title="No activity yet" description="Recent timeline entries will appear here." />
        ) : (
          <Stack gap={0}>
            {data.recent_activity.map((a, i) => (
              <ActivityRow key={i}>
                <Badge tone="neutral" outline size="sm">{a.type}</Badge>
                <div>
                  <p style={{ margin: 0, fontSize: 14 }}>{a.summary}</p>
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>{new Date(a.created_at).toLocaleString()}</p>
                </div>
              </ActivityRow>
            ))}
          </Stack>
        )}
      </Card>
    </Shell>
  );
}
