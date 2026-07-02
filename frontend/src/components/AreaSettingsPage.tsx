/**
 * AreaSettingsPage — the shared two-panel "settings/help" shell.
 *
 * PageHeader → Separator → Shell (NavRail + ContentPane), stacking to a
 * single column below 1024px (NavRail becomes a full-width block above the
 * content instead of a sidebar). Used by SettingsPage and GuidePage so both
 * look and behave identically — grouped nav on the left, active section's
 * content on the right.
 */
import type { ReactNode } from 'react';
import styled from 'styled-components';
import { PageHeader, Separator, Button } from '@ledgr/ui';
import { Plus } from 'lucide-react';

export interface SettingsItem {
  key: string;
  label: ReactNode;
  icon: ReactNode;
  content: ReactNode;
  addLabel?: string;
  onAdd?: () => void;
}

export interface SettingsGroup {
  label: string;
  items: SettingsItem[];
}

interface AreaSettingsPageProps {
  icon: ReactNode;
  eyebrow?: string;
  title: ReactNode;
  subtitle: string;
  groups: SettingsGroup[];
  activeKey: string;
  onActiveKeyChange: (key: string) => void;
  /** Extra content above the nav list (e.g. a search box). */
  navHeader?: ReactNode;
  /** Extra content below the nav list (e.g. a support link). */
  navFooter?: ReactNode;
  /** Optional banner rendered between the header and the layout shell. */
  banner?: ReactNode;
}

const Shell = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[6]};

  @media (max-width: 1023px) {
    flex-direction: column;
  }
`;

const NavRail = styled.nav`
  width: 260px;
  flex-shrink: 0;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  padding: ${({ theme }) => theme.spacing[3]} ${({ theme }) => theme.spacing[2]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[4]};

  @media (min-width: 1024px) {
    position: sticky;
    top: ${({ theme }) => theme.spacing[6]};
  }

  @media (max-width: 1023px) {
    width: 100%;
  }
`;

const GroupBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const GroupLabel = styled.div`
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.color.mutedForeground};
  padding: 0 ${({ theme }) => theme.spacing[2]} 6px;
`;

const GroupItems = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-left: ${({ theme }) => theme.spacing[3]};
  padding-left: 9px;
  border-left: 1px solid ${({ theme }) => theme.color.border};
`;

const NavItem = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  text-align: left;
  padding: ${({ theme }) => theme.spacing[2]};
  border-radius: ${({ theme }) => theme.radii.md};
  border: none;
  background: ${({ $active, theme }) => ($active ? `${theme.color.accent}14` : 'transparent')};
  color: ${({ $active, theme }) => ($active ? theme.color.accent : theme.color.foreground)};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ $active, theme }) => ($active ? theme.typography.fontWeight.semibold : theme.typography.fontWeight.medium)};
  cursor: pointer;
  transition: background ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
    color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover {
    background: ${({ theme, $active }) => ($active ? `${theme.color.accent}1f` : theme.color.muted)};
  }

  svg {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: ${({ $active, theme }) => ($active ? theme.color.accent : theme.color.mutedForeground)};
  }
`;

const ContentPane = styled.div`
  flex: 1;
  min-width: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
`;

const ContentHeader = styled.div`
  display: flex;
  justify-content: flex-end;
`;

export function AreaSettingsPage({
  icon, eyebrow, title, subtitle, groups, activeKey, onActiveKeyChange, navHeader, navFooter, banner,
}: AreaSettingsPageProps) {
  const activeItem = groups.flatMap(g => g.items).find(i => i.key === activeKey);

  return (
    <>
      <PageHeader icon={icon} eyebrow={eyebrow} title={title} subtitle={subtitle} />
      <Separator />
      {banner}
      <Shell>
        <NavRail aria-label={`${title} sections`}>
          {navHeader}
          {groups.map(group => (
            <GroupBlock key={group.label}>
              <GroupLabel>{group.label}</GroupLabel>
              <GroupItems>
                {group.items.map(item => (
                  <NavItem
                    key={item.key}
                    type="button"
                    $active={item.key === activeKey}
                    onClick={() => onActiveKeyChange(item.key)}
                  >
                    {item.icon}
                    {item.label}
                  </NavItem>
                ))}
              </GroupItems>
            </GroupBlock>
          ))}
          {navFooter}
        </NavRail>
        <ContentPane>
          {activeItem?.onAdd && (
            <ContentHeader>
              <Button variant="primary" size="sm" startIcon={<Plus />} onClick={activeItem.onAdd}>
                {activeItem.addLabel ?? `Add ${activeItem.label}`}
              </Button>
            </ContentHeader>
          )}
          {activeItem?.content}
        </ContentPane>
      </Shell>
    </>
  );
}
