"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  getAdminStats,
  listAdminFactories,
  listAdminReports,
  listAdminRequests,
  listAdminSuppliers,
  updateAdminReport,
  updateAdminSupplier,
} from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { WorkspaceShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["admin"]);

  const statsQuery = useQuery({
    queryKey: ["admin-stats"],
    queryFn: getAdminStats,
    enabled: isAuthorized,
  });
  const suppliersQuery = useQuery({
    queryKey: ["admin-suppliers"],
    queryFn: listAdminSuppliers,
    enabled: isAuthorized,
  });
  const factoriesQuery = useQuery({
    queryKey: ["admin-factories"],
    queryFn: listAdminFactories,
    enabled: isAuthorized,
  });
  const requestsQuery = useQuery({
    queryKey: ["admin-requests"],
    queryFn: listAdminRequests,
    enabled: isAuthorized,
  });
  const reportsQuery = useQuery({
    queryKey: ["admin-reports"],
    queryFn: listAdminReports,
    enabled: isAuthorized,
  });

  const supplierMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "verified" | "suspended" | "pending";
    }) => updateAdminSupplier(id, { verificationStatus: status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-suppliers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast.success("Supplier verification updated");
    },
  });

  const reportMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      updateAdminReport(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-reports"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast.success("Report status updated");
    },
  });

  if (authLoading || !isAuthorized) return null;

  const stats = statsQuery.data;

  return (
    <WorkspaceShell
      title="Platform Operations & Governance"
      subtitle="Verify suppliers, monitor factory procurement activity, and review flagged entries."
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">Factories</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {stats?.totalFactories ?? "…"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">Suppliers (Verified / Pending)</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {stats ? `${stats.verifiedSuppliers} / ${stats.pendingSuppliers}` : "…"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">Requests (Confirmed)</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {stats ? `${stats.totalRequests} (${stats.confirmedRequests})` : "…"}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs">Open Reports</CardDescription>
              <CardTitle className="text-2xl tabular-nums text-amber-700">
                {stats?.openReports ?? "…"}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs defaultValue="suppliers" className="space-y-4">
          <TabsList className="flex-wrap">
            <TabsTrigger value="suppliers">
              Suppliers ({(suppliersQuery.data ?? []).length})
            </TabsTrigger>
            <TabsTrigger value="factories">
              Factories ({(factoriesQuery.data ?? []).length})
            </TabsTrigger>
            <TabsTrigger value="requests">
              Requests ({(requestsQuery.data ?? []).length})
            </TabsTrigger>
            <TabsTrigger value="reports">
              Reports ({(reportsQuery.data ?? []).length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="suppliers">
            <Card id="suppliers">
          <CardHeader className="border-b pb-4">
            <CardTitle>Supplier Verification &amp; Activity</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Business</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">SKUs</TableHead>
                  <TableHead className="text-right">Quotes</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(suppliersQuery.data ?? []).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <p className="font-medium text-slate-900">{s.businessName}</p>
                      <p className="text-xs text-slate-500">
                        {s.email} · {s.phone}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          s.verificationStatus === "verified"
                            ? "success"
                            : s.verificationStatus === "suspended"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {s.verificationStatus}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {s.inventoryCount}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {s.responseCount}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {s.reliabilityScore.toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        {s.verificationStatus !== "verified" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              supplierMutation.mutate({ id: s.id, status: "verified" })
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Verify
                          </Button>
                        )}
                        {s.verificationStatus !== "suspended" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              supplierMutation.mutate({ id: s.id, status: "suspended" })
                            }
                          >
                            <XCircle className="h-3.5 w-3.5 text-rose-600" />
                            Suspend
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
          </TabsContent>

          <TabsContent value="factories">
            <Card id="factories">
          <CardHeader className="border-b pb-4">
            <CardTitle>Registered Factories</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organization</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead className="text-right">Requests</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(factoriesQuery.data ?? []).map((f) => (
                  <TableRow key={f.id}>
                    <TableCell>
                      <p className="font-medium text-slate-900">{f.organizationName}</p>
                      <p className="text-xs text-slate-500">{f.address}</p>
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {f.email} · {f.phone}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {f.requestCount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
          </TabsContent>

          <TabsContent value="requests">
            <Card id="requests">
          <CardHeader className="border-b pb-4">
            <CardTitle>Platform Request Monitor</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Part</TableHead>
                  <TableHead>Factory</TableHead>
                  <TableHead>Urgency</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Matches / Quotes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(requestsQuery.data ?? []).map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <p className="font-mono text-xs font-semibold">{r.partNumber}</p>
                      <p className="text-xs text-slate-500">{r.partName}</p>
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">{r.factoryName}</TableCell>
                    <TableCell>
                      <Badge variant={r.urgency === "critical" ? "danger" : "outline"}>
                        {r.urgency}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.status === "confirmed" ? "success" : "secondary"}>
                        {r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {r.matchCount} / {r.responseCount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
          </TabsContent>

          <TabsContent value="reports">
            <Card id="reports">
          <CardHeader className="border-b pb-4">
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              Flagged &amp; Suspicious Entries
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {(reportsQuery.data?.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No reported entries at this time.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Target</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportsQuery.data!.map((rep) => (
                    <TableRow key={rep.id}>
                      <TableCell className="text-xs">
                        <span className="font-semibold uppercase">{rep.targetType}</span>
                        <p className="font-mono text-[11px] text-slate-500">{rep.targetId}</p>
                      </TableCell>
                      <TableCell className="text-xs text-slate-700">{rep.reason}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{rep.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              reportMutation.mutate({ id: rep.id, status: "resolved" })
                            }
                          >
                            Resolve
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              reportMutation.mutate({ id: rep.id, status: "dismissed" })
                            }
                          >
                            Dismiss
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
          </TabsContent>
        </Tabs>
      </div>
    </WorkspaceShell>
  );
}
