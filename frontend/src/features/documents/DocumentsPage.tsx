import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Document as Doc, Client } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, FileText, Sparkles, Brain } from 'lucide-react';

export function DocumentsPage() {
  const [selectedClient, setSelectedClient] = useState<string>('all');
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
  });

  const { data: docs = [], isLoading } = useQuery<Doc[]>({
    queryKey: ['documents', selectedClient],
    queryFn: () => api.get(`/documents${selectedClient !== 'all' ? `?client_id=${selectedClient}` : ''}`),
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!selectedClient || selectedClient === 'all') throw new Error('Select a client first');
      const formData = new FormData();
      formData.append('file', file);
      formData.append('client_id', selectedClient);
      return api.upload<Doc>('/documents', formData);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  });

  const extract = useMutation({
    mutationFn: (docId: string) => api.post<{ doc_class: string; summary: string; fields: Record<string, unknown> }>(`/ai/extract-document/${docId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['documents'] }),
  });

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Documents</h1>
          <p className="text-muted-foreground">Upload and analyze client documents</p>
        </div>
        <div className="flex gap-2 items-center">
          <Select value={selectedClient} onValueChange={(v) => v && setSelectedClient(v)}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Select client" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Clients</SelectItem>
              {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => { if (e.target.files?.[0]) upload.mutate(e.target.files[0]); }} />
          <Button onClick={() => fileRef.current?.click()} disabled={selectedClient === 'all' || upload.isPending}>
            <Upload className="h-4 w-4 mr-2" /> {upload.isPending ? 'Uploading...' : 'Upload'}
          </Button>
        </div>
      </div>

      {upload.isError && <p className="text-sm text-destructive">{(upload.error as Error).message}</p>}

      {isLoading ? <p className="text-muted-foreground">Loading...</p> : docs.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-center">
            <FileText className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground">No documents yet. Select a client and upload files.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {docs.map((doc) => (
            <Card key={doc.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    <div>
                      <CardTitle className="text-sm">{doc.filename}</CardTitle>
                      <p className="text-xs text-muted-foreground">{doc.size ? `${(doc.size / 1024).toFixed(1)} KB` : ''} — {new Date(doc.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                  {doc.doc_class && <Badge variant="outline">{doc.doc_class}</Badge>}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {doc.ai_summary ? (
                  <div className="bg-muted/50 p-3 rounded-lg">
                    <p className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1"><Brain className="h-3 w-3" /> AI Summary</p>
                    <p className="text-sm">{doc.ai_summary}</p>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => extract.mutate(doc.id)} disabled={extract.isPending}>
                    <Sparkles className={`h-3 w-3 mr-1 ${extract.isPending ? 'animate-spin' : ''}`} />
                    Analyze with AI
                  </Button>
                )}
                {extract.isError && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                    {extract.error instanceof Error ? extract.error.message : 'AI analysis failed'}
                  </p>
                )}
                {doc.extracted_fields && Object.keys(doc.extracted_fields).length > 0 && (
                  <div className="text-xs space-y-1">
                    {Object.entries(doc.extracted_fields).filter(([k]) => !['urgent', 'urgency_reason', 'deadline_date'].includes(k)).map(([k, v]) => (
                      <div key={k} className="flex gap-2">
                        <span className="text-muted-foreground capitalize">{k.replace(/_/g, ' ')}:</span>
                        <span>{String(v)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-xs text-muted-foreground italic">AI-extracted data is advisory. Verify before filing.</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
