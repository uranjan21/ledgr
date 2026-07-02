/**
 * DocumentsPage — a single per-client document workspace, glass redesign.
 *
 * Left = clients; right = that client's required-document checklist, uploaded
 * files, and an unmapped-files "To map" queue — split across three sub-tabs.
 * Consistent glass language with the WhatsApp Hub.
 */
import { FileText } from 'lucide-react';
import { GlassPage, GlassHero, GlassHeroIcon, GlassHeroText } from '@/components/glass';
import { DocumentWorkspace } from './DocumentWorkspace';

export function DocumentsPage() {
  return (
    <GlassPage>
      <GlassHero>
        <GlassHeroIcon><FileText /></GlassHeroIcon>
        <GlassHeroText>
          <p className="eyebrow">Documents</p>
          <h1>Documents</h1>
          <p>One workspace per client — track required documents and manage the files you've collected.</p>
        </GlassHeroText>
      </GlassHero>
      <DocumentWorkspace />
    </GlassPage>
  );
}
