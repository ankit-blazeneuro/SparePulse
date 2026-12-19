"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, MapPin, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { SupplierIncomingRequest } from "@/lib/api";
import {
  ApiClientError,
  listSupplierRequests,
  submitSupplierDirectResponse,
} from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { formatCurrency } from "@/lib/utils";
import { WorkspaceShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

export default function SupplierRequestsPage() {
  const queryClient = useQueryClient();
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["supplier", "admin"]);

  const [activeReq, setActiveReq] = React.useState<SupplierIncomingRequest | null>(null);
  const [availQty, setAvailQty] = React.useState("1");
  const [unitPrice, setUnitPrice] = React.useState("400");
  const [pickupTime, setPickupTime] = React.useState("Ready in 45 mins");
  const [remarks, setRemarks] = React.useState("");

  const requestsQuery = useQuery({
    queryKey: ["supplier-requests"],
    queryFn: listSupplierRequests,
    enabled: isAuthorized,
    refetchInterval: 5000,
  });

  const respondMutation = useMutation({
    mutationFn: ({
      requestId,
      status,
    }: {
      requestId: string;
      status: "available" | "unavailable";
    }) =>
      submitSupplierDirectResponse(requestId, {
        responseStatus: status,
        availableQuantity: status === "available" ? Number(availQty) : undefined,
        unitPrice: status === "available" ? Number(unitPrice) : undefined,
        pickupTime: status === "available" ? pickupTime : undefined,
        remarks,
      }),
    onSuccess: () => {
      setActiveReq(null);
      queryClient.invalidateQueries({ queryKey: ["supplier-requests"] });
      toast.success("Response sent to factory");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to submit response");
    },
  });

  if (authLoading || !isAuthorized) return null;

  return (
    <WorkspaceShell
      title="Incoming Requests & Response History"
      subtitle="Respond directly to matched factory requests or track confirmed orders."
    >
      <div className="space-y-4">
        <Dialog
          open={Boolean(activeReq)}
          onOpenChange={(open) => {
            if (!open) setActiveReq(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                Respond to {activeReq?.factoryName} — {activeReq?.partNumber}
              </DialogTitle>
              <DialogDescription>
                Requested: {activeReq?.quantity ?? 0} pcs
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Available Qty</Label>
                  <Input
                    type="number"
                    min={1}
                    value={availQty}
                    onChange={(e) => setAvailQty(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Unit Price (INR)</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Pickup Readiness</Label>
                  <Input
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Remarks</Label>
                <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" onClick={() => setActiveReq(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={respondMutation.isPending || !activeReq}
                onClick={() =>
                  activeReq &&
                  respondMutation.mutate({
                    requestId: activeReq.requestId,
                    status: "unavailable",
                  })
                }
              >
                <XCircle className="h-4 w-4" />
                Mark DON&apos;T HAVE IT
              </Button>
              <Button
                className="bg-emerald-700 hover:bg-emerald-800"
                disabled={respondMutation.isPending || !activeReq}
                onClick={() =>
                  activeReq &&
                  respondMutation.mutate({
                    requestId: activeReq.requestId,
                    status: "available",
                  })
                }
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirm HAVE IT
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {requestsQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : (requestsQuery.data?.length ?? 0) === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No incoming matched requests yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {requestsQuery.data!.map((req) => {
              const isClosed = ["confirmed", "cancelled", "expired"].includes(
                req.requestStatus,
              );
              return (
                <Card key={req.requestId} className={req.isConfirmedForMe ? "border-emerald-400" : undefined}>
                  <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {req.partNumber}
                        </span>
                        <Badge
                          variant={
                            req.urgency === "critical"
                              ? "danger"
                              : req.urgency === "high"
                                ? "warning"
                                : "outline"
                          }
                        >
                          {req.urgency}
                        </Badge>
                        {req.isConfirmedForMe ? (
                          <Badge variant="success">Confirmed Order</Badge>
                        ) : (
                          <Badge variant="secondary">{req.requestStatus}</Badge>
                        )}
                      </div>
                      <p className="text-sm text-slate-700">
                        {req.partName} · Qty <span className="font-mono">{req.quantity}</span>
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5" />
                        {req.factoryName} · {req.locationLabel} ({req.distanceKm.toFixed(1)} km)
                      </p>
                      {req.response && (
                        <p className="text-xs text-slate-600">
                          Your quote:{" "}
                          <span className="font-semibold">
                            {req.response.responseStatus === "available"
                              ? `HAVE IT · ${req.response.availableQuantity} pcs @ ${formatCurrency(req.response.unitPrice ?? 0)} · ${req.response.pickupTime}`
                              : "DON'T HAVE IT"}
                          </span>
                        </p>
                      )}
                    </div>
                    {!isClosed && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setActiveReq(req);
                          setAvailQty(String(req.quantity));
                        }}
                      >
                        {req.response ? "Update Quote" : "Respond Now"}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
