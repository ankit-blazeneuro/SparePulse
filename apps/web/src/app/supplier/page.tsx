"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Boxes, CheckCircle2, Inbox, ShieldCheck, Star } from "lucide-react";
import {
  getSupplierProfile,
  listSupplierInventory,
  listSupplierRequests,
} from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { WorkspaceShell } from "@/components/app-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function SupplierDashboardPage() {
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["supplier", "admin"]);

  const profileQuery = useQuery({
    queryKey: ["supplier-profile"],
    queryFn: getSupplierProfile,
    enabled: isAuthorized,
  });

  const inventoryQuery = useQuery({
    queryKey: ["supplier-inventory"],
    queryFn: listSupplierInventory,
    enabled: isAuthorized,
  });

  const requestsQuery = useQuery({
    queryKey: ["supplier-requests"],
    queryFn: listSupplierRequests,
    enabled: isAuthorized,
    refetchInterval: 5000,
  });

  if (authLoading || !isAuthorized) return null;

  const profile = profileQuery.data;
  const inventory = inventoryQuery.data ?? [];
  const requests = requestsQuery.data ?? [];
  const confirmedCount = requests.filter((r) => r.isConfirmedForMe).length;
  const pendingCount = requests.filter(
    (r) => !r.response && !["confirmed", "cancelled", "expired"].includes(r.requestStatus),
  ).length;

  return (
    <WorkspaceShell
      title={profile?.businessName || "Supplier Dashboard"}
      subtitle={profile?.address || "Manage inventory, incoming requests, and pickup confirmations."}
      actions={
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/supplier/inventory">Manage Inventory</Link>
          </Button>
          <Button asChild>
            <Link href="/supplier/requests">Incoming Requests ({pendingCount})</Link>
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {profile?.verificationStatus === "pending" && (
          <Alert variant="warning">
            <ShieldCheck className="h-4 w-4" />
            <AlertTitle>Pending Verification</AlertTitle>
            <AlertDescription>
              Your business is currently <span className="font-semibold">pending verification</span>.
              You can populate your spare-parts inventory now; once approved by an admin, you will
              receive factory breakdown matches.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between text-xs">
                <span>Verification &amp; Rating</span>
                <ShieldCheck className="h-4 w-4 text-slate-400" />
              </CardDescription>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Badge
                  variant={
                    profile?.verificationStatus === "verified"
                      ? "success"
                      : profile?.verificationStatus === "suspended"
                        ? "danger"
                        : "warning"
                  }
                >
                  {profile?.verificationStatus || "…"}
                </Badge>
                <span className="inline-flex items-center gap-1 text-base font-semibold">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                  {profile ? profile.reliabilityScore.toFixed(2) : "—"}
                </span>
              </CardTitle>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between text-xs">
                <span>Active SKUs</span>
                <Boxes className="h-4 w-4 text-slate-400" />
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {inventoryQuery.isLoading ? "…" : inventory.length}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between text-xs">
                <span>Pending Requests</span>
                <Inbox className="h-4 w-4 text-slate-400" />
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums text-amber-700">
                {requestsQuery.isLoading ? "…" : pendingCount}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center justify-between text-xs">
                <span>Confirmed Orders</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums text-emerald-700">
                {requestsQuery.isLoading ? "…" : confirmedCount}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Card>
          <CardHeader className="border-b pb-4">
            <CardTitle>Confirmed &amp; Active Factory Requests</CardTitle>
            <CardDescription>
              Live status of factories waiting for quotes or confirmed for pickup.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            {requestsQuery.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : requests.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No matched incoming requests yet.
              </p>
            ) : (
              <div className="space-y-3">
                {requests.slice(0, 5).map((r) => (
                  <div
                    key={r.requestId}
                    className="flex flex-col justify-between gap-2 rounded-md border p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {r.partNumber}
                        </span>
                        <Badge variant="outline">{r.quantity} pcs</Badge>
                        {r.isConfirmedForMe && <Badge variant="success">Confirmed for Pickup</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {r.partName} · {r.factoryName} ({r.distanceKm.toFixed(1)} km)
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/supplier/requests">Review</Link>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
