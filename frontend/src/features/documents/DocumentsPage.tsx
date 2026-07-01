/**
 * DocumentsPage — a single per-client document workspace.
 *
 * Replaces the old two-tab (Library + Collection Tracker) layout with one unified
 * master-detail screen (see DocumentWorkspace): left = clients, right = that
 * client's required-document checklist + their uploaded files with AI analysis.
 * Consistent with Billing → By Client and the WhatsApp Hub.
 */
import styled from 'styled-components';
import { PageHeader, Separator } from '@ledgr/ui';
import { FileText } from 'lucide-react';
import { DocumentWorkspace } from './DocumentWorkspace';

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

export function DocumentsPage() {
  return (
    <Shell>
      <PageHeader
        icon={<FileText />}
        eyebrow="Documents"
        title="Documents"
        subtitle="One workspace per client — track required documents and manage the files you've collected."
      />
      <Separator />
      <DocumentWorkspace />
    </Shell>
  );
}
