/**
 * DocumentsPage — a single per-client document workspace.
 *
 * Left = clients; right = that client's required-document checklist, uploaded
 * files, and an unmapped-files "To map" queue — split across three sub-tabs.
 * Uses the app's global PageHeader + theme, consistent with Filing/Compliance.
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
