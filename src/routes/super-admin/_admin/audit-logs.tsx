import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Search, ShieldCheck } from "lucide-react";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import { formatDateTime } from "@/lib/fishreo-types";

export const Route = createFileRoute("/super-admin/_admin/audit-logs")({
  head: () => ({
    meta: [{ title: "Audit Logs — FishReo Super Admin" }],
  }),
  component: SuperAdminAuditLogsPage,
});

function SuperAdminAuditLogsPage() {
  const adminApi = useSuperAdminApi();
  const [action, setAction] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [
      "super-admin",
      adminApi.isDemoAdmin ? "demo" : "cloud",
      "audit-logs",
      action,
      search,
      page,
    ],
    queryFn: () =>
      adminApi.listAuditLogs({ action, search: search || undefined, page, pageSize: 15 }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Security Audit Logs</h1>
        <p className="text-sm text-muted-foreground">
          Immutable log of Super Admin logins, account activations/deactivations, profile edits, and
          every Login as User impersonation session start/end.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search actor, target user, or action…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <Select
            value={action}
            onValueChange={(v) => {
              setAction(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Filter Action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              <SelectItem value="impersonation_started">Impersonation Started</SelectItem>
              <SelectItem value="impersonation_ended">Impersonation Ended</SelectItem>
              <SelectItem value="impersonation_expired">Impersonation Expired</SelectItem>
              <SelectItem value="user_activated">User Activated</SelectItem>
              <SelectItem value="user_deactivated">User Deactivated</SelectItem>
              <SelectItem value="user_profile_updated">User Profile Updated</SelectItem>
              <SelectItem value="super_admin_login">Super Admin Login</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {error && <SuperAdminErrorState error={error} onRetry={() => void refetch()} />}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Audit Trail
          </CardTitle>
          <CardDescription>
            {data ? `${data.logs.total} events recorded` : "Loading…"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Super Admin Actor</TableHead>
                <TableHead>Target Account</TableHead>
                <TableHead>Metadata</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    Loading audit logs…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                (data?.logs.items ?? []).map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(log.created_at)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-xs">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{log.actor_email}</TableCell>
                    <TableCell>
                      <p className="text-sm font-medium">{log.target_name ?? "—"}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {log.target_email ?? log.target_user_id ?? ""}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-muted-foreground max-w-xs truncate">
                      {log.metadata ? JSON.stringify(log.metadata) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && (data?.logs.items.length ?? 0) === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No audit log entries match your filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {data && data.logs.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
              <span>
                Page {data.logs.page} of {data.logs.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.logs.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {data && data.impersonationSessions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              Impersonation Sessions ({data.impersonationSessions.length})
            </CardTitle>
            <CardDescription>
              Start, expiration, and return timestamps for every Login as User session.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Session ID</TableHead>
                  <TableHead>Admin User</TableHead>
                  <TableHead>Target User</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Ended / Expires</TableHead>
                  <TableHead>End Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.impersonationSessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.id.slice(0, 8)}…</TableCell>
                    <TableCell className="font-mono text-xs">
                      {s.admin_user_id.slice(0, 8)}…
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {s.target_user_id.slice(0, 8)}…
                    </TableCell>
                    <TableCell className="text-xs">{formatDateTime(s.started_at)}</TableCell>
                    <TableCell className="text-xs">
                      {s.ended_at ? formatDateTime(s.ended_at) : formatDateTime(s.expires_at)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={s.ended_at ? "secondary" : "default"}>
                        {s.end_reason ?? "active"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
