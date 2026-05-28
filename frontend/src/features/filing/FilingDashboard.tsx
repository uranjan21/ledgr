import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import styled from 'styled-components';
import { Card } from '@ledgr/ui';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { ConsolidatedSummary } from '@/types';

const STATUS_COLORS: Record<string, string> = {
  pending_data:       '#9CA3AF',
  data_requested:     '#FCD34D',
  data_received:      '#93C5FD',
  data_verified:      '#A5B4FC',
  filing_in_progress: '#FEA08B',
  filed:              '#86EFAC',
};

// ── Styles ────────────────────────────────────────────────────────────────────
const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[6]};
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: ${({ theme }) => theme.spacing[4]};
`;

const StatCard = styled(Card)`
  padding: ${({ theme }) => theme.spacing[4]};
`;

const StatLabel = styled.p`
  font-size: 0.75rem;
  font-weight: 500;
  color: ${({ theme }) => theme.color.mutedForeground};
  margin: 0 0 4px;
`;

const StatValue = styled.p<{ $tone?: 'default' | 'success' | 'warning' | 'danger' }>`
  font-size: 1.875rem;
  font-weight: 700;
  margin: 0;
  color: ${({ $tone, theme }) => {
    switch ($tone) {
      case 'success': return theme.color.success;
      case 'warning': return theme.color.warning;
      case 'danger':  return theme.color.destructive;
      default:        return theme.color.foreground;
    }
  }};
`;

const ChartsGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[6]};
`;

const ChartCard = styled(Card)`
  padding: ${({ theme }) => theme.spacing[6]};
`;

const ChartTitle = styled.h3`
  font-size: 0.9375rem;
  font-weight: 600;
  color: ${({ theme }) => theme.color.foreground};
  margin: 0 0 ${({ theme }) => theme.spacing[4]};
`;

const TableCard = styled(Card)`
  padding: ${({ theme }) => theme.spacing[6]};
  overflow-x: auto;
`;

const StyledTable = styled.table`
  width: 100%;
  font-size: 0.875rem;
  border-collapse: collapse;

  th {
    text-align: left;
    padding: 8px 0;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    font-weight: 600;
    color: ${({ theme }) => theme.color.mutedForeground};
  }

  td {
    padding: 8px 0;
    border-bottom: 1px solid ${({ theme }) => theme.color.border};
    color: ${({ theme }) => theme.color.foreground};
  }

  tr:hover td {
    background: ${({ theme }) => theme.color.muted}60;
  }
`;

const Filed = styled.td`
  color: ${({ theme }) => theme.color.success} !important;
  font-weight: 600;
`;

const Pending = styled.td`
  color: ${({ theme }) => theme.color.destructive} !important;
`;

const InProgress = styled.td`
  color: ${({ theme }) => theme.color.warning} !important;
`;

// ── Component ─────────────────────────────────────────────────────────────────
export function FilingDashboard() {
  const { data: summaries = [] } = useQuery<ConsolidatedSummary[]>({
    queryKey: ['filing-summary-consolidated'],
    queryFn: () => api.get('/gst-filing/summary/consolidated'),
  });

  const byFrequency = summaries.reduce((acc, s) => {
    const existing = acc.find(x => x.frequency === s.frequency);
    if (existing) {
      existing.total   += s.total;
      existing.filed   += s.filed;
      existing.pending += s.total - s.filed;
    } else {
      acc.push({ frequency: s.frequency, total: s.total, filed: s.filed, pending: s.total - s.filed });
    }
    return acc;
  }, [] as Array<{ frequency: string; total: number; filed: number; pending: number }>);

  const statusCounts = summaries.reduce((acc, s) => {
    acc.pending_data       += s.pending_data;
    acc.data_requested     += s.data_requested;
    acc.data_received      += s.data_received;
    acc.data_verified      += s.data_verified;
    acc.filing_in_progress += s.filing_in_progress;
    acc.filed              += s.filed;
    return acc;
  }, { pending_data: 0, data_requested: 0, data_received: 0, data_verified: 0, filing_in_progress: 0, filed: 0 });

  const pieData = Object.entries(statusCounts).map(([status, count]) => ({
    name:  status.replace(/_/g, ' ').toUpperCase(),
    value: count,
  }));

  const totalClients = byFrequency.reduce((sum, f) => sum + f.total, 0);

  return (
    <Wrap>
      <StatsGrid>
        <StatCard><StatLabel>Total Clients</StatLabel><StatValue>{totalClients}</StatValue></StatCard>
        <StatCard><StatLabel>Filed</StatLabel><StatValue $tone="success">{statusCounts.filed}</StatValue></StatCard>
        <StatCard><StatLabel>In Progress</StatLabel><StatValue $tone="warning">{statusCounts.filing_in_progress}</StatValue></StatCard>
        <StatCard><StatLabel>Pending</StatLabel><StatValue $tone="danger">{statusCounts.pending_data + statusCounts.data_requested}</StatValue></StatCard>
      </StatsGrid>

      <ChartsGrid>
        <ChartCard>
          <ChartTitle>By Filing Frequency</ChartTitle>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={byFrequency}>
              <XAxis dataKey="frequency" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="filed"   stackId="a" fill="#86EFAC" />
              <Bar dataKey="pending" stackId="a" fill="#FCA5A5" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard>
          <ChartTitle>Status Distribution</ChartTitle>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" labelLine={false} label={{ fontSize: 12 }} outerRadius={80} dataKey="value">
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.name.toLowerCase().replace(/ /g, '_')] || '#9CA3AF'} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </ChartsGrid>

      <TableCard>
        <ChartTitle>Details by Period</ChartTitle>
        <StyledTable>
          <thead>
            <tr>
              <th>Period</th>
              <th>Frequency</th>
              <th>Total</th>
              <th>Pending</th>
              <th>In Progress</th>
              <th>Filed</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map((s) => (
              <tr key={`${s.period}-${s.frequency}`}>
                <td style={{ fontWeight: 500 }}>{s.period}</td>
                <td>{s.frequency}</td>
                <td>{s.total}</td>
                <Pending>{s.pending_data + s.data_requested}</Pending>
                <InProgress>{s.filing_in_progress}</InProgress>
                <Filed>{s.filed}</Filed>
              </tr>
            ))}
          </tbody>
        </StyledTable>
      </TableCard>
    </Wrap>
  );
}
