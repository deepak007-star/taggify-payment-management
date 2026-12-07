"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, Image as ImageIcon, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ATTACHMENT_MAX_BYTES, formatDateTime, type AttachmentRow } from "@taggify/shared";
import { ConfirmReasonDialog } from "@/components/app/confirm-reason-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAppMutation } from "@/lib/queries";

/** Payment proofs (PRD 8): upload, view and remove, each gated by its own permission. */
export function PaymentAttachments({ paymentId, canUpload }: { paymentId: string; canUpload: boolean }) {
  const { can } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [target, setTarget] = useState<AttachmentRow | null>(null);

  const list = useQuery({
    queryKey: ["attachments", paymentId],
    queryFn: () => api.get<AttachmentRow[]>(`/api/payments/${paymentId}/attachments`),
    enabled: can("attachment.view"),
  });
  const remove = useAppMutation((id: string) => api.delete(`/api/attachments/${id}`), {
    invalidate: [["attachments", paymentId]],
    success: () => "Attachment removed",
  });

  async function upload(file: File) {
    if (file.size > ATTACHMENT_MAX_BYTES) {
      toast.error("Files must be 10 MB or smaller");
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/payments/${paymentId}/attachments`, { method: "POST", body, credentials: "same-origin" });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(err?.error?.message ?? `Upload failed (${res.status})`);
      }
      toast.success(`${file.name} uploaded`);
      await list.refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  if (!can("attachment.view")) return null;

  return (
    <>
      {canUpload && can("attachment.upload") && (
        <div className="mb-3">
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" id={`proof-${paymentId}`} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button type="button" variant="outline" size="default" disabled={uploading} onClick={() => inputRef.current?.click()}>
            <Paperclip className="size-4" aria-hidden />
            {uploading ? "Uploading…" : "Add payment proof"}
          </Button>
          <p className="mt-1 text-xs text-muted-foreground">JPG, PNG, WebP or PDF, up to 10 MB.</p>
        </div>
      )}
      {list.isPending ? (
        <p className="text-small text-muted-foreground">Loading…</p>
      ) : list.isError ? (
        <p className="text-sm text-destructive">Could not load attachments.</p>
      ) : list.data.length === 0 ? (
        <p className="text-small text-muted-foreground">No payment proof attached.</p>
      ) : (
        <ul className="card divide-y divide-divider overflow-hidden px-5">
          {list.data.map((a) => (
            <li key={a.id} className="flex items-center gap-3 border-b border-border py-2">
              {a.mimeType === "application/pdf" ? <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden /> : <ImageIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
              <div className="min-w-0 flex-1">
                <a href={`/api/attachments/${a.id}/file`} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-primary-text hover:underline">{a.fileName}</a>
                <p className="text-caption font-normal text-muted-foreground">{(a.sizeBytes / 1024).toFixed(0)} KB · {formatDateTime(a.createdAt)}{a.uploadedByName && ` · ${a.uploadedByName}`}</p>
              </div>
              {can("attachment.delete") && (
                <Button variant="ghost" size="icon-lg" className="size-10 text-destructive hover:text-destructive" aria-label={`Remove ${a.fileName}`} onClick={() => setTarget(a)}>
                  <Trash2 className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmReasonDialog
        open={!!target}
        onOpenChange={(v) => !v && setTarget(null)}
        title={target ? `Remove ${target.fileName}?` : ""}
        description="The file is deleted. The audit log keeps a record that it existed."
        confirmLabel="Remove file"
        reasonRequired={false}
        onConfirm={async () => { if (target) await remove.mutateAsync(target.id); }}
      />
    </>
  );
}
