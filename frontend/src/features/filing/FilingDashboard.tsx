import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { Card } from '@/components/ui/card';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { ConsolidatedSummary } from '@/types';

const STATUS_COLORS: Record<string, string> = {
  pending_data: '#9CA3AF',
  data_requested: '#FCD34D',
  data_received: '#93C5FD',
  data_verified: '#A5B4FC',
  filing_in_progress: '#FEA08B',
  filed: '#86EFAC',
};

export function FilingDashboard() {
  const { data: summaries = [] } = useQuery<ConsolidatedSummary[]>({
    queryKey: ['filing-summary-consolidated'],
    queryFn: () => api.get('/gst-filing/summary/consolidated'),
  });

  // Prepare data for charts
  const byFrequency = summaries.reduce((acc, s) => {
    const freq = s.frequency;
    const existing = acc.find(x => x.frequency === freq);
    if (existing) {
      existing.total += s.total;
      existing.filed += s.filed;
      existing.pending += s.total - s.filed;
    } else {
      acc.push({
        frequency: freq,
        total: s.total,
        filed: s.filed,
        pending: s.total - s.filed,
      });
    }
    return acc;
  }, [] as Array<{ frequency: string; total: number; filed: number; pending: number }>);

  const statusCounts = summaries.reduce((acc, s) => {
    acc.pending_data += s.pending_data;
    acc.data_requested += s.data_requested;
    acc.data_received += s.data_received;
    acc.data_verified += s.data_verified;
    acc.filing_in_progress += s.filing_in_progress;
    acc.filed += s.filed;
    return acc;
  }, {
    pending_data: 0,
    data_requested: 0,
    data_received: 0,
    data_verified: 0,
    filing_in_progress: 0,
    filed: 0,
  });

  const pieData = Object.entries(statusCounts).map(([status, count]) => ({
    name: status.replace(/_/g, ' ').toUpperCase(),
    value: count,
  }));

  const totalClients = byFrequency.reduce((sum, f) => sum + f.total, 0);

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-gray-600 font-medium">Total Clients</p>
          <p className="text-3xl font-bold text-gray-900">{totalClients}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-gray-600 font-medium">Filed</p>
          <p className="text-3xl font-bold text-green-600">{statusCounts.filed}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-gray-600 font-medium">In Progress</p>
          <p className="text-3xl font-bold text-orange-600">{statusCounts.filing_in_progress}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-gray-600 font-medium">Pending</p>
          <p className="text-3xl font-bold text-red-600">{statusCounts.pending_data + statusCounts.data_requested}</p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-2 gap-6">
        {/* Frequency Breakdown */}
        <Card className="p-6">
          <h3 className="font-semibold mb-4">By Filing Frequency</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={byFrequency}>
              <XAxis dataKey="frequency" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="filed" stackId="a" fill="#86EFAC" />
              <Bar dataKey="pending" stackId="a" fill="#FCA5A5" />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Status Distribution */}
        <Card className="p-6">
          <h3 className="font-semibold mb-4">Status Distribution</h3>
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
        </Card>
      </div>

      {/* Details by Period */}
      <Card className="p-6">
        <h3 className="font-semibold mb-4">Details by Period</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2">Period</th>
                <th>Frequency</th>
                <th>Total</th>
                <th>Pending</th>
                <th>In Progress</th>
                <th>Filed</th>
              </tr>
            </thead>
            <tbody>
              {summaries?.map((s) => (
                <tr key={`${s.period}-${s.frequency}`} className="border-b hover:bg-gray-50">
                  <td className="py-2 font-medium">{s.period}</td>
                  <td>{s.frequency}</td>
                  <td>{s.total}</td>
                  <td className="text-red-600">{s.pending_data + s.data_requested}</td>
                  <td className="text-orange-600">{s.filing_in_progress}</td>
                  <td className="text-green-600 font-semibold">{s.filed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
