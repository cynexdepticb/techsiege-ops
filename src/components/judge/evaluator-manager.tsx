"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, KeyRound, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type EvaluatorRow = {
  id: string;
  name: string;
  email: string;
  userId: string | null;
  active: boolean;
  scores: number;
  /** Assignment id per track the judge holds, keyed by track id. */
  trackAssignments: Record<string, string>;
};

export type TrackOption = { id: string; name: string; teams: number };

type Issued = { email: string; password: string };

/** Super-admin tool: create evaluator logins and issue/reset passwords. */
export function EvaluatorManager({
  evaluators,
  tracks,
}: {
  evaluators: EvaluatorRow[];
  tracks: TrackOption[];
}) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", org: "" });
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);

  async function call(method: "POST" | "PATCH", body: unknown): Promise<Issued | null> {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/judging/evaluators", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const first = data.fields ? Object.values(data.fields)[0] : null;
        throw new Error(String(first ?? data.error ?? "Could not complete that."));
      }
      router.refresh();
      return { email: data.email, password: data.password };
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete that.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    const r = await call("POST", form);
    if (r) {
      setIssued(r);
      setForm({ name: "", email: "", org: "" });
    }
  }

  async function reset(userId: string) {
    const r = await call("PATCH", { userId });
    if (r) setIssued(r);
  }

  async function toggleTrack(e: EvaluatorRow, trackId: string) {
    const held = e.trackAssignments[trackId];
    setBusy(true);
    try {
      const res = held
        ? await fetch(`/api/admin/assignments?id=${held}`, { method: "DELETE" })
        : await fetch("/api/admin/assignments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ panelId: e.id, trackId }),
          });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Could not update tracks.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update tracks.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(`Email: ${issued.email}\nPassword: ${issued.password}`);
      toast.success("Credentials copied");
    } catch {
      toast.error("Copy failed — select and copy manually.");
    }
  }

  const valid = form.name.trim().length >= 2 && form.email.includes("@");

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle>Evaluator logins</CardTitle>
        <CardDescription>
          Create a judge and their sign-in in one step, then tick the tracks they may judge. Judges
          see only teams in their tracks. Passwords are shown once — share them securely.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="ev-name" className="text-xs">Name</Label>
            <Input id="ev-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-email" className="text-xs">Email</Label>
            <Input id="ev-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-org" className="text-xs">Organisation (optional)</Label>
            <Input id="ev-org" value={form.org} onChange={(e) => setForm({ ...form, org: e.target.value })} />
          </div>
          <Button onClick={create} disabled={busy || !valid}>
            <UserPlus className="size-4" /> Create login
          </Button>
        </div>

        {issued ? (
          <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
            <p className="mb-1 font-medium">Credentials — shown only now</p>
            <p className="font-mono">{issued.email}</p>
            <p className="font-mono">{issued.password}</p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="outline" onClick={copy}>
                <Copy className="size-4" /> Copy
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setIssued(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        ) : null}

        {evaluators.length > 0 ? (
          <ul className="divide-y rounded-md border">
            {evaluators.map((e) => (
              <li key={e.id} className="space-y-2 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{e.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {e.email} · {e.scores} scores
                    </div>
                  </div>
                  {e.userId ? <Badge variant="success">Has login</Badge> : <Badge variant="outline">No login</Badge>}
                  {e.userId ? (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => reset(e.userId!)}>
                      <KeyRound className="size-4" /> Reset password
                    </Button>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Tracks:</span>
                  {tracks.length === 0 ? (
                    <span className="text-xs text-muted-foreground">no tracks configured</span>
                  ) : (
                    tracks.map((t) => {
                      const on = Boolean(e.trackAssignments[t.id]);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          disabled={busy}
                          aria-pressed={on}
                          onClick={() => toggleTrack(e, t.id)}
                          className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors disabled:opacity-50 ${
                            on ? "border-primary bg-primary/15 font-medium" : "text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {t.name} · {t.teams}
                        </button>
                      );
                    })
                  )}
                </div>
                {e.userId && Object.keys(e.trackAssignments).length === 0 ? (
                  <p className="text-xs text-amber-500">No tracks yet — this judge will see no teams.</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
