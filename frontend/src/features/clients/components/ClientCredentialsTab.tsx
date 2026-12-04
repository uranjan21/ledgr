import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Dialog, EmptyState, Skeleton, Stack, AreaToolbar } from '@ledgr/ui';
import { Plus, Key, Eye, EyeOff, Trash2, Edit2, Copy, Check } from 'lucide-react';
import { SearchField } from '@/components/Toolbar';
import styled from 'styled-components';
import { api } from '@/api/client';
import type { ClientCredential } from '@/types';
import { useAuth } from '@/lib/auth';



const CredentialList = styled.div`
  display: flex;
  flex-direction: column;
  border: 1px solid var(--ledgr-border);
  border-radius: 8px;
  background: var(--ledgr-card);
  overflow: hidden;
`;

const CredRow = styled.div`
  display: grid;
  grid-template-columns: 2fr 2fr 2fr 1fr auto;
  gap: 16px;
  padding: 16px;
  border-bottom: 1px solid var(--ledgr-border);
  align-items: center;
  
  &:last-child {
    border-bottom: none;
  }
`;

const CredHeaderRow = styled(CredRow)`
  background: var(--ledgr-muted);
  padding: 12px 16px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ledgr-muted-foreground);
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const Cell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

const PrimaryText = styled.span`
  font-size: 14px;
  font-weight: 500;
  color: var(--ledgr-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const MonoText = styled.span`
  font-size: 14px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  color: var(--ledgr-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const SecondaryText = styled.span`
  font-size: 12px;
  color: var(--ledgr-muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const IconButton = styled.button`
  background: none;
  border: none;
  padding: 6px;
  color: var(--ledgr-muted-foreground);
  cursor: pointer;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  
  &:hover {
    color: var(--ledgr-foreground);
    background: rgba(0, 0, 0, 0.05);
  }
`;

const ActionRow = styled.div`
  display: flex;
  gap: 4px;
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 16px;
`;

const Label = styled.label`
  font-size: 14px;
  font-weight: 500;
`;

const Input = styled.input`
  padding: 8px 12px;
  border: 1px solid var(--ledgr-border);
  border-radius: 8px;
  font-size: 14px;
  background: transparent;
  color: inherit;
  
  &:focus {
    outline: none;
    border-color: var(--ledgr-primary);
    box-shadow: 0 0 0 2px var(--ledgr-ring);
  }
`;

const Textarea = styled.textarea`
  padding: 8px 12px;
  border: 1px solid var(--ledgr-border);
  border-radius: 8px;
  font-size: 14px;
  min-height: 80px;
  resize: vertical;
  background: transparent;
  color: inherit;
  font-family: inherit;
  
  &:focus {
    outline: none;
    border-color: var(--ledgr-primary);
    box-shadow: 0 0 0 2px var(--ledgr-ring);
  }
`;

interface ClientCredentialsTabProps {
  clientId: string;
}

export function ClientCredentialsTab({ clientId }: ClientCredentialsTabProps) {
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingCred, setEditingCred] = useState<ClientCredential | null>(null);
  
  const [search, setSearch] = useState('');
  const [formData, setFormData] = useState({
    label: '',
    username: '',
    password: '',
    notes: '',
  });

  const { data: credentials, isLoading } = useQuery({
    queryKey: ['client', clientId, 'credentials'],
    queryFn: () => api.get<ClientCredential[]>(`/clients/${clientId}/credentials`),
  });

  const createMutation = useMutation({
    mutationFn: (data: typeof formData) => api.post(`/clients/${clientId}/credentials`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', clientId, 'credentials'] });
      setIsAddOpen(false);
      resetForm();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<typeof formData> }) => 
      api.patch(`/client-credentials/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', clientId, 'credentials'] });
      setEditingCred(null);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/client-credentials/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', clientId, 'credentials'] });
    },
  });

  const resetForm = () => {
    setFormData({ label: '', username: '', password: '', notes: '' });
  };

  const handleEdit = (cred: ClientCredential) => {
    setEditingCred(cred);
    setFormData({
      label: cred.label,
      username: cred.username || '',
      password: '', // Never populate existing password
      notes: cred.notes || '',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCred) {
      const payload: Partial<typeof formData> = { label: formData.label };
      if (formData.username !== undefined) payload.username = formData.username;
      if (formData.password) payload.password = formData.password; // Only send if changed
      if (formData.notes !== undefined) payload.notes = formData.notes;
      updateMutation.mutate({ id: editingCred.id, data: payload });
    } else {
      createMutation.mutate(formData);
    }
  };

  if (isLoading) {
    return <Stack gap={4}><Skeleton height={150} /><Skeleton height={150} /></Stack>;
  }

  const canManage = role === 'owner' || role === 'maintainer';

  const filteredCredentials = credentials?.filter(c => 
    c.label.toLowerCase().includes(search.toLowerCase()) || 
    (c.username || '').toLowerCase().includes(search.toLowerCase()) || 
    (c.notes || '').toLowerCase().includes(search.toLowerCase())
  ) || [];

  return (
    <div>
      <AreaToolbar 
        left={<SearchField value={search} onChange={setSearch} placeholder="Search credentials…" />}
        style={{ marginBottom: 24 }}
      >
        {canManage && (
          <Button onClick={() => setIsAddOpen(true)}>
            <Plus style={{ width: 16, height: 16, marginRight: 8 }} />
            Add Credential
          </Button>
        )}
      </AreaToolbar>

      {!credentials?.length ? (
        <EmptyState
          icon={<Key />}
          title="No credentials stored"
          description="Store portal passwords (GST, MCA, Income Tax) securely for this client."
          action={
            canManage ? (
              <Button onClick={() => setIsAddOpen(true)}>Add Credential</Button>
            ) : undefined
          }
        />
      ) : (
        <CredentialList>
          <CredHeaderRow>
            <span>Portal</span>
            <span>Username</span>
            <span>Password</span>
            <span>Notes</span>
            {canManage && <span style={{ textAlign: 'right' }}>Actions</span>}
          </CredHeaderRow>
          {filteredCredentials.map(cred => (
            <CredentialItem 
              key={cred.id} 
              credential={cred} 
              canManage={canManage}
              onEdit={() => handleEdit(cred)}
              onDelete={() => {
                if (window.confirm('Delete this credential?')) {
                  deleteMutation.mutate(cred.id);
                }
              }}
            />
          ))}
        </CredentialList>
      )}

      {/* Add / Edit Dialog */}
      <Dialog 
        open={isAddOpen || !!editingCred} 
        onOpenChange={(open) => {
          if (!open) {
            setIsAddOpen(false);
            setEditingCred(null);
            resetForm();
          }
        }}
        title={editingCred ? "Edit Credential" : "Add Credential"}
        description={editingCred ? "Update the credentials below." : "Store a new secure credential. Passwords are encrypted at rest."}
      >
        <form onSubmit={handleSubmit} style={{ marginTop: 'var(--ledgr-space-4)' }}>
          <FormGroup>
            <Label>Portal Name (e.g. GST Portal)</Label>
            <Input 
              required 
              value={formData.label}
              onChange={e => setFormData({ ...formData, label: e.target.value })}
              placeholder="GST Portal, Income Tax, MCA..."
            />
          </FormGroup>
          <FormGroup>
            <Label>Username / ID</Label>
            <Input 
              value={formData.username}
              onChange={e => setFormData({ ...formData, username: e.target.value })}
              placeholder="Username or ID"
            />
          </FormGroup>
          <FormGroup>
            <Label>{editingCred ? 'New Password (leave blank to keep current)' : 'Password'}</Label>
            <Input 
              type="password"
              value={formData.password}
              onChange={e => setFormData({ ...formData, password: e.target.value })}
              placeholder="Password"
              required={!editingCred}
            />
          </FormGroup>
          <FormGroup>
            <Label>Notes (Optional)</Label>
            <Textarea 
              value={formData.notes}
              onChange={e => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Any additional info, security questions..."
            />
          </FormGroup>
          
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
            <Button type="button" variant="ghost" onClick={() => {
              setIsAddOpen(false);
              setEditingCred(null);
              resetForm();
            }}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending || updateMutation.isPending}>
              {editingCred ? 'Save Changes' : 'Save Credential'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

// Sub-component for a single credential card to manage its own "reveal" state
function CredentialItem({ 
  credential, 
  canManage, 
  onEdit, 
  onDelete 
}: { 
  credential: ClientCredential; 
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'username' | 'password' | null>(null);
  
  const revealMutation = useMutation({
    mutationFn: () => api.post<{password: string}>(`/client-credentials/${credential.id}/reveal`),
    onSuccess: (data) => {
      setRevealedPassword(data.password);
      // Auto-hide after 30 seconds
      setTimeout(() => setRevealedPassword(null), 30000);
    }
  });

  const copyToClipboard = (text: string, field: 'username' | 'password') => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <CredRow>
      <Cell>
        <PrimaryText>{credential.label}</PrimaryText>
      </Cell>

      <Cell>
        {credential.username ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <MonoText>{credential.username}</MonoText>
            <IconButton onClick={() => copyToClipboard(credential.username!, 'username')} title="Copy username">
              {copiedField === 'username' ? <Check style={{ width: 14, height: 14, color: 'green' }} /> : <Copy style={{ width: 14, height: 14 }} />}
            </IconButton>
          </div>
        ) : <SecondaryText>—</SecondaryText>}
      </Cell>

      <Cell>
        {credential.has_password ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <MonoText>
              {revealedPassword ? revealedPassword : '••••••••••••'}
            </MonoText>
            {canManage && (
              <>
                {!revealedPassword ? (
                  <IconButton onClick={() => revealMutation.mutate()} title="Reveal password" disabled={revealMutation.isPending}>
                    <Eye style={{ width: 14, height: 14 }} />
                  </IconButton>
                ) : (
                  <>
                    <IconButton onClick={() => setRevealedPassword(null)} title="Hide password">
                      <EyeOff style={{ width: 14, height: 14 }} />
                    </IconButton>
                    <IconButton onClick={() => copyToClipboard(revealedPassword, 'password')} title="Copy password">
                      {copiedField === 'password' ? <Check style={{ width: 14, height: 14, color: 'green' }} /> : <Copy style={{ width: 14, height: 14 }} />}
                    </IconButton>
                  </>
                )}
              </>
            )}
          </div>
        ) : <SecondaryText>—</SecondaryText>}
      </Cell>
      
      <Cell>
        <SecondaryText title={credential.notes || ''}>
          {credential.notes || '—'}
        </SecondaryText>
      </Cell>

      {canManage && (
        <ActionRow style={{ justifyContent: 'flex-end' }}>
          <IconButton onClick={onEdit} title="Edit">
            <Edit2 style={{ width: 14, height: 14 }} />
          </IconButton>
          <IconButton onClick={onDelete} title="Delete">
            <Trash2 style={{ width: 14, height: 14, color: 'var(--ledgr-destructive)' }} />
          </IconButton>
        </ActionRow>
      )}
    </CredRow>
  );
}
