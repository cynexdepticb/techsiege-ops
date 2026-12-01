"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Member = { id?: string; name: string; email: string; phone: string; branchYear: string; isLead: boolean };

/** Inline correction form for a registration: team basics and every member. */
export function RegistrationEditForm({
  registrationId,
  members,
  minMembers,
  maxMembers,
  onCancel,
  onSaved,
}: {
  registrationId: string;
  members: Member[];
  minMembers: number;
  maxMembers: number;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [people, setPeople] = useState(members);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const setPerson = (i: number, patch: Partial<Member>) =>
    setPeople((p) => p.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));

  const addPerson = () =>
    setPeople((p) => [...p, { name: "", email: "", phone: "", branchYear: "", isLead: false }]);
  const removePerson = (i: number) => setPeople((p) => p.filter((_, idx) => idx !== i));
  const canAdd = people.length < maxMembers;
  const canRemove = people.length > minMembers;

  async function save() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/event-registrations/${registrationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          members: people.map(({ id, name, email, phone, branchYear }) => ({ ...(id ? { id } : {}), name, email, phone, branchYear })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const first = data.fields ? Object.values(data.fields)[0] : null;
        setError(String(first ?? data.error ?? "Could not save the changes."));
        return;
      }
      if (data.unchanged) {
        toast.message("No changes to save");
      } else if (data.email?.failed > 0) {
        toast.warning("Details updated, but some notification emails failed to send");
      } else {
        toast.success(`Details updated · ${data.email?.sent ?? 0} notification(s) sent`);
      }
      router.refresh();
      onSaved();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        {people.map((m, i) => (
          <fieldset key={m.id ?? `new-${i}`} className="space-y-2 border border-border bg-muted/20 p-4">
            <legend className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
              Member {i + 1} {m.isLead ? <Badge variant="default">Team leader</Badge> : null}
              {!m.id ? <Badge variant="muted">New</Badge> : null}
            </legend>
            <Input aria-label="Name" placeholder="Full name" value={m.name} onChange={(e) => setPerson(i, { name: e.target.value })} />
            <Input aria-label="Email" type="email" placeholder="Email" value={m.email} onChange={(e) => setPerson(i, { email: e.target.value })} />
            <Input aria-label="Phone" placeholder="Phone" value={m.phone} onChange={(e) => setPerson(i, { phone: e.target.value })} />
            <Input aria-label="Branch / year" placeholder="Branch / year" value={m.branchYear} onChange={(e) => setPerson(i, { branchYear: e.target.value })} />
            {!m.isLead ? (
              <button
                type="button"
                onClick={() => removePerson(i)}
                disabled={!canRemove || busy}
                title={canRemove ? "Remove this member" : `A team needs at least ${minMembers} members`}
                className="inline-flex items-center gap-1 text-xs text-destructive hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline"
              >
                <Trash2 className="size-3.5" /> Remove member
              </button>
            ) : null}
          </fieldset>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" onClick={addPerson} disabled={!canAdd || busy}>
          <Plus className="size-4" /> Add member
        </Button>
        <span className="text-xs text-muted-foreground">
          {people.length} of {minMembers === maxMembers ? maxMembers : `${minMembers}–${maxMembers}`} members
          {!canAdd ? " · team is full" : ""}
        </span>
      </div>

      <p className="text-xs text-muted-foreground">
        Changes apply everywhere immediately, including the ticket page and check-in list. The team leader
        and anyone added, removed or changed (old and new email) get an email listing what changed. Tickets
        already emailed keep the old name, so re-send them if a name changed.
      </p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={save} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />} Save changes
        </Button>
      </div>
    </div>
  );
}
