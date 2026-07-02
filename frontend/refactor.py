import re
import sys

with open('src/features/clients/ClientDetailPage.tsx', 'r') as f:
    content = f.read()

# 1. Imports
content = content.replace(
    "import { useNavigate, useParams } from 'react-router-dom';",
    "import { useNavigate, useParams, useSearchParams } from 'react-router-dom';"
)
content = content.replace(
    "Dialog, Tooltip, EmptyState, Skeleton, Stack, } from '@ledgr/ui';",
    "Dialog, Tooltip, EmptyState, Skeleton, Stack, HeaderActionPortal, } from '@ledgr/ui';\nimport { AreaSettingsPage, type SettingsGroup } from '@/components/AreaSettingsPage';"
)

# 2. Hooks
hooks_old = """  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();"""
hooks_new = """  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeKey = searchParams.get('tab') || 'overview';
  const setActiveKey = (v: string) => setSearchParams(v === 'overview' ? {} : { tab: v }, { replace: true });
  const queryClient = useQueryClient();"""
content = content.replace(hooks_old, hooks_new)

# 3. Extract TabsContent
def get_tab(name):
    m = re.search(r'<TabsContent value="'+name+r'"[^>]*>(.*?)</TabsContent>', content, re.DOTALL)
    if not m:
        print(f"Error: Could not find tab {name}")
        sys.exit(1)
    return m.group(1).strip()

overview = get_tab('overview')
compliance = get_tab('compliance')
tasks = get_tab('tasks')
documents = get_tab('documents')
billing = get_tab('billing')
communication = get_tab('communication')
credentials = get_tab('credentials')
notes = get_tab('notes')
activity = get_tab('activity')

# 4. Construct groups
groups_str = f"""
  const groups: SettingsGroup[] = [
    {{
      label: 'Profile',
      items: [
        {{ key: 'overview', label: 'Overview', icon: <UserIcon style={{{{ width: 14, height: 14 }}}} />, content: (
          {overview}
        )}},
        {{ key: 'credentials', label: 'Credentials', icon: <KeyRound style={{{{ width: 14, height: 14 }}}} />, content: (
          {credentials}
        )}},
        {{ key: 'notes', label: `Notes (${{notes.length}})`, icon: <StickyNote style={{{{ width: 14, height: 14 }}}} />, content: (
          {notes}
        )}},
      ]
    }},
    {{
      label: 'Work',
      items: [
        {{ key: 'compliance', label: <Stack direction="row" align="center" justify="between" style={{{{ width: '100%' }}}}><span>Compliance</span>{{events.filter(e => e.status !== 'filed').length > 0 && <Badge tone="warning" size="sm">{{events.filter(e => e.status !== 'filed').length}}</Badge>}}</Stack>, icon: <AlertTriangle style={{{{ width: 14, height: 14 }}}} />, content: (
          {compliance}
        )}},
        {{ key: 'tasks', label: `Tasks (${{tasks.filter(t => t.status !== 'done').length}})`, icon: <ListChecks style={{{{ width: 14, height: 14 }}}} />, content: (
          {tasks}
        )}},
        {{ key: 'documents', label: `Documents (${{docs.length}})`, icon: <FileText style={{{{ width: 14, height: 14 }}}} />, content: (
          {documents}
        )}},
        {{ key: 'billing', label: <Stack direction="row" align="center" justify="between" style={{{{ width: '100%' }}}}><span>Billing</span>{{invoices.filter(i => i.status !== 'paid').length > 0 && <Badge tone="warning" size="sm">{{invoices.filter(i => i.status !== 'paid').length}}</Badge>}}</Stack>, icon: <ReceiptIcon style={{{{ width: 14, height: 14 }}}} />, content: (
          {billing}
        )}},
        {{ key: 'communication', label: 'Messages', icon: <Mail style={{{{ width: 14, height: 14 }}}} />, content: (
          {communication}
        )}},
      ]
    }},
    {{
      label: 'History',
      items: [
        {{ key: 'activity', label: 'Activity', icon: <Activity style={{{{ width: 14, height: 14 }}}} />, content: (
          {activity}
        )}},
      ]
    }}
  ];

  const pendingBanner = client.onboarding_status === 'pending_approval' ? (
    <PendingApprovalBanner client={{client}} isOwner={{role === 'owner'}} />
  ) : client.onboarding_status === 'rejected' ? (
    <PendingBannerBase $tone="destructive">
      <AlertTriangle />
      <span>This client\\'s onboarding was rejected and is not active.</span>
    </PendingBannerBase>
  ) : undefined;
"""

# 5. Extract Header actions
header_actions = """        <Stack direction="row" gap={2} wrap style={{ flexShrink: 0 }}>
          <Tooltip content="Copy client portal link">
            <Button variant="outline" size="sm" onClick={copyPortalLink} startIcon={portalCopied ? <CheckCircle2 /> : <LinkIcon />}>
              {portalCopied ? 'Copied!' : 'Portal Link'}
            </Button>
          </Tooltip>
          <Button variant="outline" size="sm" startIcon={<Edit />} onClick={() => setEditOpen(true)}>Edit</Button>
          {role === 'owner' && (
            <Button variant="destructive" size="sm" startIcon={<Trash2 />} onClick={() => setDeleteOpen(true)}>Delete</Button>
          )}
        </Stack>"""

# 6. Build new return statement
new_return = f"""
  return (
    <Shell>
      <HeaderActionPortal>
{header_actions}
      </HeaderActionPortal>

      <AreaSettingsPage
        icon={{client.client_type === 'individual' ? <UserIcon /> : <Building2 />}}
        eyebrow="Client Profile"
        title={{<Stack direction="row" align="center" gap={{3}} wrap>{{client.name}} <Badge tone={{client.status === 'active' ? 'success' : 'neutral'}}>{{client.status}}</Badge> <HealthChip $tone={{healthCfg.tone}}><healthCfg.Icon /> Health {{healthScore}}<span className="denom">/ 100</span></HealthChip></Stack>}}
        subtitle={{CLIENT_TYPES[client.client_type] + (groupName ? ` · ${{groupName}}` : '')}}
        groups={{groups}}
        activeKey={{activeKey}}
        onActiveKeyChange={{setActiveKey}}
        banner={{pendingBanner}}
      />

      <Disclaimer>Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals.</Disclaimer>

      <EditClientDialog client={{client}} open={{editOpen}} onClose={{() => setEditOpen(false)}} />
      <DeleteClientDialog
        client={{client}}
        open={{deleteOpen}}
        confirm={{deleteConfirm}}
        onConfirmChange={{setDeleteConfirm}}
        onClose={{() => {{ setDeleteOpen(false); setDeleteConfirm(''); }}}}
        onDeleted={{() => {{
          queryClient.invalidateQueries({{ queryKey: ['clients'] }});
          navigate('/clients');
        }}}}
      />
    </Shell>
  );
"""

# Replace everything from <Header> to <Disclaimer> (excluding Disclaimer)
body_pattern = r'<Header>.*</Tabs>'
body_m = re.search(body_pattern, content, re.DOTALL)
if body_m:
    # insert groups string right before return (
    content = content.replace('  return (', groups_str + new_return + "  // old return")
    # Actually, we can just replace the whole return block
    ret_m = re.search(r'  return \(.*</Shell>\s*\);', content, re.DOTALL)
    if ret_m:
        content = content.replace(ret_m.group(0), new_return.strip())
        content = content.replace("const portalLink = `${window.location.origin}/portal/${client.id}`;\n  const copyPortalLink = () => {\n    navigator.clipboard.writeText(portalLink).then(() => {\n      setPortalCopied(true);\n      setTimeout(() => setPortalCopied(false), 2000);\n    });\n  };\n", "const portalLink = `${window.location.origin}/portal/${client.id}`;\n  const copyPortalLink = () => {\n    navigator.clipboard.writeText(portalLink).then(() => {\n      setPortalCopied(true);\n      setTimeout(() => setPortalCopied(false), 2000);\n    });\n  };\n" + groups_str)
        with open('src/features/clients/ClientDetailPage.tsx', 'w') as f:
            f.write(content)
        print("Success")
    else:
        print("Error: Could not find return block")
else:
    print("Error: Could not find <Header> block")
