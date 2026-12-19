"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageSquareShare,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { LiveMatchResponseItem, MatchType } from "@sparepulse/shared";
import {
  ApiClientError,
  cancelRequest,
  confirmSupplier,
  generateWhatsAppLink,
  getLiveRequestResponses,
  markWhatsAppShared,
} from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { formatCurrency } from "@/lib/utils";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const MATCH_TYPE_META: Record<
  MatchType,
  { label: string; variant: "success" | "info" | "secondary" | "warning" }
> = {
  exact: { label: "Exact Part #", variant: "success" },
  normalized: { label: "Normalized Part #", variant: "info" },
  equivalent: { label: "Verified Equivalent", variant: "secondary" },
  fuzzy: { label: "Fuzzy (Unconfirmed)", variant: "warning" },
};

export default function FactoryRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const requestId = params.id;
  const queryClient = useQueryClient();
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["factory", "admin"]);

  const [lastShareLink, setLastShareLink] = React.useState<{
    supplierName: string;
    whatsappUrl: string;
    responseUrl: string;
  } | null>(null);
  const [confirmCandidate, setConfirmCandidate] = React.useState<LiveMatchResponseItem | null>(
    null,
  );

  const liveQuery = useQuery({
    queryKey: ["request-live", requestId],
    queryFn: () => getLiveRequestResponses(requestId),
    enabled: isAuthorized && Boolean(requestId),
    // Poll every 4 seconds while request is active
    refetchInterval: (query) => {
      const st = query.state.data?.request.status;
      if (st === "confirmed" || st === "cancelled" || st === "expired") {
        return false;
      }
      return 4000;
    },
  });

  const waMutation = useMutation({
    mutationFn: async (supplierId: string) => {
      const link = await generateWhatsAppLink(requestId, supplierId);
      await markWhatsAppShared(requestId, supplierId);
      return link;
    },
    onSuccess: (data) => {
      setLastShareLink({
        supplierName: data.supplierName,
        whatsappUrl: data.whatsappUrl,
        responseUrl: data.responseUrl,
      });
      queryClient.invalidateQueries({ queryKey: ["request-live", requestId] });
      toast.success(`WhatsApp link ready for ${data.supplierName}`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Could not generate link");
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (supplierId: string) => confirmSupplier(requestId, supplierId),
    onSuccess: () => {
      setConfirmCandidate(null);
      queryClient.invalidateQueries({ queryKey: ["request-live", requestId] });
      queryClient.invalidateQueries({ queryKey: ["factory-requests"] });
      toast.success("Supplier confirmed! Procurement locked.");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Confirmation failed");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelRequest(requestId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["request-live", requestId] });
      toast.success("Request cancelled");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Cancel failed");
    },
  });

  if (authLoading || !isAuthorized) return null;

  const data = liveQuery.data;
  const req = data?.request;
  const summary = data?.summary;
  const items = data?.items ?? [];
  const isClosed =
    req?.status === "confirmed" || req?.status === "cancelled" || req?.status === "expired";

  return (
    <WorkspaceShell
      title={req ? `${req.partNumber} — ${req.partName}` : "Request Dispatch & Live Quotes"}
      subtitle={
        req
          ? `Qty: ${req.quantity} · ${req.locationLabel} · Status: ${req.status.toUpperCase()}`
          : "Loading matched suppliers and live polling feed..."
      }
      actions={
        <>
          <Button asChild variant="outline" size="sm">
            <Link href="/factory">
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
          </Button>
          {!isClosed && req && (
            <Button
              variant="outline"
              size="sm"
              className="text-rose-700"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              Cancel Request
            </Button>
          )}
        </>
      }
    >
      {liveQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !data || !req || !summary ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-slate-500">
            Could not load this procurement request.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Confirmed Banner */}
          {req.status === "confirmed" && (
            <Alert variant="success">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Supplier Confirmed</AlertTitle>
              <AlertDescription>
                Confirmed on {req.confirmedAt ? new Date(req.confirmedAt).toLocaleString() : "—"}
                . Both factory and supplier dashboards now reflect the locked pickup order.
              </AlertDescription>
            </Alert>
          )}

          {/* Live Polling KPI Row */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="text-xs">Contacted</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {summary.suppliersContacted} / {summary.totalMatches}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="text-xs">Responses Received</CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {summary.responsesReceived}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="text-xs">Available</CardDescription>
                <CardTitle className="text-xl tabular-nums text-emerald-700">
                  {summary.availableSuppliers}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="text-xs">Unavailable</CardDescription>
                <CardTitle className="text-xl tabular-nums text-slate-500">
                  {summary.unavailableSuppliers}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="text-xs">Pending</CardDescription>
                <CardTitle className="text-xl tabular-nums text-amber-700">
                  {summary.pendingResponses}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          {/* Generated WhatsApp Share Drawer */}
          {lastShareLink && (
            <Card className="border-emerald-200 bg-emerald-50/50">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    WhatsApp Dispatch Ready for {lastShareLink.supplierName}
                  </p>
                  <p className="break-all font-mono text-xs text-slate-600">
                    {lastShareLink.responseUrl}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="bg-white"
                    onClick={() => {
                      navigator.clipboard.writeText(lastShareLink.responseUrl);
                      toast.success("Response link copied");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </Button>
                  <Button asChild size="sm" className="bg-emerald-700 hover:bg-emerald-800">
                    <a
                      href={lastShareLink.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open WhatsApp
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Confirmation Dialog */}
          <Dialog
            open={Boolean(confirmCandidate)}
            onOpenChange={(open) => {
              if (!open) setConfirmCandidate(null);
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  Confirm Supplier: {confirmCandidate?.supplierName}
                </DialogTitle>
                <DialogDescription>
                  This locks the procurement request atomically and updates supplier inventory.
                </DialogDescription>
              </DialogHeader>
              {confirmCandidate && (
                <div className="rounded-md border bg-muted/50 p-3 text-xs text-foreground">
                  Quote:{" "}
                  <span className="font-mono font-semibold">
                    {formatCurrency(confirmCandidate.unitPrice ?? 0, confirmCandidate.currency)}
                  </span>{" "}
                  / unit · Total:{" "}
                  <span className="font-mono font-semibold">
                    {formatCurrency(confirmCandidate.totalPrice ?? 0, confirmCandidate.currency)}
                  </span>{" "}
                  · Pickup:{" "}
                  <span className="font-medium">{confirmCandidate.pickupTime}</span>
                </div>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setConfirmCandidate(null)}
                >
                  Cancel
                </Button>
                <Button
                  disabled={confirmMutation.isPending || !confirmCandidate}
                  onClick={() =>
                    confirmCandidate &&
                    confirmMutation.mutate(confirmCandidate.supplierId)
                  }
                >
                  <ShieldCheck className="h-4 w-4" />
                  {confirmMutation.isPending ? "Confirming..." : "Confirm & Lock Order"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Comparison Table */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
              <div>
                <CardTitle>Matched Suppliers &amp; Live Responses</CardTitle>
                <CardDescription>
                  {isClosed
                    ? "Request is closed."
                    : "Polling every 4 seconds for incoming supplier quotes."}
                </CardDescription>
              </div>
              {!isClosed && (
                <Badge variant="outline" className="gap-1.5 font-normal">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Live Polling
                </Badge>
              )}
            </CardHeader>
            <CardContent className="pt-4">
              {items.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No verified suppliers matched this part number.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Supplier &amp; Match</TableHead>
                      <TableHead>Distance</TableHead>
                      <TableHead>Response</TableHead>
                      <TableHead className="text-right">Avail. Qty</TableHead>
                      <TableHead className="text-right">Quoted Price</TableHead>
                      <TableHead>Pickup Time</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => {
                      const meta = MATCH_TYPE_META[item.matchType];
                      return (
                        <TableRow
                          key={item.supplierId}
                          className={item.isConfirmed ? "bg-emerald-50/60" : undefined}
                        >
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-slate-900">
                                {item.supplierName}
                              </span>
                              {item.isConfirmed && (
                                <Badge variant="success">Confirmed</Badge>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                              <span className="font-mono text-[11px] text-slate-500">
                                {item.matchingPartNumber}
                              </span>
                            </div>
                            {item.isFuzzyWarning && (
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-800">
                                <AlertTriangle className="h-3 w-3" />
                                Unconfirmed fuzzy match — verify part before confirming
                              </p>
                            )}
                          </TableCell>

                          <TableCell className="tabular-nums text-xs">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              {item.distanceKm.toFixed(1)} km
                            </span>
                            <p className="text-[11px] text-slate-400">
                              ~{item.estimatedTravelKm.toFixed(1)} km road
                            </p>
                          </TableCell>

                          <TableCell>
                            {item.responseStatus === "available" ? (
                              <Badge variant="success">HAVE IT</Badge>
                            ) : item.responseStatus === "unavailable" ? (
                              <Badge variant="secondary" className="gap-1">
                                <XCircle className="h-3 w-3" />
                                DON&apos;T HAVE IT
                              </Badge>
                            ) : item.notificationStatus === "shared" ||
                              item.notificationStatus === "link_generated" ? (
                              <Badge variant="warning">Pending Reply</Badge>
                            ) : (
                              <Badge variant="outline">Not Contacted</Badge>
                            )}
                            {item.remarks && (
                              <p className="mt-1 max-w-[160px] truncate text-[11px] text-slate-500">
                                {item.remarks}
                              </p>
                            )}
                          </TableCell>

                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {item.availableQuantity ?? item.inventoryQuantity}
                            <p className="text-[10px] text-slate-400">
                              {item.availableQuantity != null ? "Confirmed" : "Catalog"}
                            </p>
                          </TableCell>

                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {item.unitPrice != null ? (
                              <>
                                <p className="font-semibold text-slate-900">
                                  {formatCurrency(item.unitPrice, item.currency)}/ea
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Total {formatCurrency(item.totalPrice ?? 0, item.currency)}
                                </p>
                              </>
                            ) : (
                              <span className="text-slate-400">
                                Ref {formatCurrency(item.referenceUnitPrice, item.currency)}
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="text-xs text-slate-700">
                            {item.pickupTime || "—"}
                          </TableCell>

                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              {!isClosed && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={waMutation.isPending}
                                  onClick={() => waMutation.mutate(item.supplierId)}
                                >
                                  <MessageSquareShare className="h-3.5 w-3.5" />
                                  WhatsApp
                                </Button>
                              )}
                              {!isClosed && item.responseStatus === "available" && (
                                <Button
                                  size="sm"
                                  onClick={() => setConfirmCandidate(item)}
                                >
                                  Confirm
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </WorkspaceShell>
  );
}
