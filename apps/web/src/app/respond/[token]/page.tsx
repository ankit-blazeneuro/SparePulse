"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { ResponseStatus } from "@sparepulse/shared";
import {
  ApiClientError,
  getPublicRespondSummary,
  submitPublicResponse,
} from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { AppLogoIcon } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/table";

export default function PublicSupplierRespondPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const queryClient = useQueryClient();

  const summaryQuery = useQuery({
    queryKey: ["public-respond", token],
    queryFn: () => getPublicRespondSummary(token),
    enabled: Boolean(token),
    retry: false,
  });

  const [choice, setChoice] = React.useState<ResponseStatus | null>(null);
  const [availableQuantity, setAvailableQuantity] = React.useState<string>("");
  const [unitPrice, setUnitPrice] = React.useState<string>("");
  const [pickupTime, setPickupTime] = React.useState<string>("Ready in 45 mins");
  const [remarks, setRemarks] = React.useState<string>("");

  React.useEffect(() => {
    if (summaryQuery.data && !availableQuantity) {
      setAvailableQuantity(String(summaryQuery.data.quantity));
    }
  }, [summaryQuery.data, availableQuantity]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!choice) throw new Error("Choose availability first");
      const qtyNum = Number(availableQuantity);
      const priceNum = Number(unitPrice);
      const requestedQty = summaryQuery.data?.quantity ?? 1;
      const billQty = Math.min(qtyNum || 0, requestedQty);

      return submitPublicResponse(token, {
        responseStatus: choice,
        availableQuantity: choice === "available" ? qtyNum : undefined,
        unitPrice: choice === "available" ? priceNum : undefined,
        totalPrice:
          choice === "available" ? Math.round(priceNum * billQty * 100) / 100 : undefined,
        pickupTime: choice === "available" ? pickupTime : undefined,
        remarks,
      });
    },
    onSuccess: () => {
      toast.success("Response submitted to factory");
      queryClient.invalidateQueries({ queryKey: ["public-respond", token] });
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to submit response");
    },
  });

  const summary = summaryQuery.data;
  const qtyNum = Number(availableQuantity) || 0;
  const priceNum = Number(unitPrice) || 0;
  const billQty = summary ? Math.min(qtyNum, summary.quantity) : qtyNum;
  const computedTotal = Math.round(priceNum * billQty * 100) / 100;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AppLogoIcon className="h-6 w-6 text-slate-900" />
            <div>
              <p className="text-sm font-semibold text-slate-900">SparePulse Dispatch</p>
              <p className="text-xs text-slate-500">Secure Supplier Response</p>
            </div>
          </div>
          {summary && (
            <Badge
              variant={
                summary.urgency === "critical"
                  ? "danger"
                  : summary.urgency === "high"
                    ? "warning"
                    : "outline"
              }
            >
              {summary.urgency.toUpperCase()} URGENCY
            </Badge>
          )}
        </div>

        {summaryQuery.isLoading ? (
          <Card className="bg-white">
            <CardContent className="space-y-3 pt-6">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-12 w-full" />
            </CardContent>
          </Card>
        ) : summaryQuery.isError || !summary ? (
          <Card className="bg-white">
            <CardContent className="flex flex-col items-center py-12 text-center">
              <AlertTriangle className="h-9 w-9 text-amber-600" />
              <p className="mt-3 text-base font-semibold text-slate-900">
                Response Link Unavailable
              </p>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                This WhatsApp response link is invalid, expired, or has been revoked.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            {summary.isConfirmedForMe && (
              <div className="flex items-start gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-950">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                <div>
                  <p className="text-sm font-semibold">Order Confirmed by Factory</p>
                  <p className="text-xs text-emerald-900">
                    {summary.factoryName} has confirmed your quote for pickup. Prepare{" "}
                    {summary.quantity} unit(s) of {summary.partNumber}.
                  </p>
                </div>
              </div>
            )}

            <Card className="bg-white">
              <CardHeader className="border-b pb-4">
                <CardDescription>Request for {summary.supplierName}</CardDescription>
                <CardTitle className="text-lg">
                  <span className="font-mono">{summary.partNumber}</span> — {summary.partName}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 pt-4 text-sm">
                <div className="grid grid-cols-2 gap-3 rounded-md border bg-slate-50 p-3">
                  <div>
                    <p className="text-xs text-slate-500">Factory</p>
                    <p className="font-medium text-slate-900">{summary.factoryName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Requested Quantity</p>
                    <p className="flex items-center gap-1 font-mono font-semibold text-slate-900">
                      <Package className="h-3.5 w-3.5 text-slate-500" />
                      {summary.quantity} pcs
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-600">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span>{summary.locationLabel}</span>
                </div>

                {summary.description && (
                  <p className="rounded-md border bg-white p-3 text-xs text-slate-700">
                    {summary.description}
                  </p>
                )}

                {summary.imageUrl && (
                  <img
                    src={summary.imageUrl}
                    alt={summary.partName}
                    className="max-h-56 w-full rounded-md border object-cover"
                  />
                )}

                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    Link expires {new Date(summary.expiresAt).toLocaleString()}
                  </span>
                </div>
              </CardContent>
            </Card>

            {summary.alreadyResponded && summary.submittedResponse ? (
              <Card className="bg-white">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    {summary.submittedResponse.responseStatus === "available" ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-slate-500" />
                    )}
                    Response Recorded
                  </CardTitle>
                  <CardDescription>
                    Submitted on{" "}
                    {new Date(summary.submittedResponse.respondedAt).toLocaleString()}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>
                    Status:{" "}
                    <Badge
                      variant={
                        summary.submittedResponse.responseStatus === "available"
                          ? "success"
                          : "secondary"
                      }
                    >
                      {summary.submittedResponse.responseStatus === "available"
                        ? "HAVE IT"
                        : "DON'T HAVE IT"}
                    </Badge>
                  </p>
                  {summary.submittedResponse.responseStatus === "available" && (
                    <div className="grid grid-cols-2 gap-2 rounded-md border bg-slate-50 p-3 text-xs">
                      <div>
                        <span className="text-slate-500">Available Qty:</span>{" "}
                        <span className="font-mono font-semibold">
                          {summary.submittedResponse.availableQuantity}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Unit Price:</span>{" "}
                        <span className="font-mono font-semibold">
                          {formatCurrency(summary.submittedResponse.unitPrice ?? 0)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Total Quote:</span>{" "}
                        <span className="font-mono font-semibold">
                          {formatCurrency(summary.submittedResponse.totalPrice ?? 0)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Pickup:</span>{" "}
                        <span className="font-medium">
                          {summary.submittedResponse.pickupTime}
                        </span>
                      </div>
                    </div>
                  )}
                  {summary.submittedResponse.remarks && (
                    <p className="text-xs text-slate-600">
                      Remarks: {summary.submittedResponse.remarks}
                    </p>
                  )}
                </CardContent>
              </Card>
            ) : summary.expired ||
              ["confirmed", "cancelled", "expired"].includes(summary.requestStatus) ? (
              <Card className="bg-white">
                <CardContent className="py-6 text-center text-sm text-slate-600">
                  {summary.expired
                    ? "This response link has expired."
                    : `This request is already ${summary.requestStatus}.`}
                </CardContent>
              </Card>
            ) : (
              <Card className="bg-white">
                <CardHeader>
                  <CardTitle className="text-base">Confirm Part Availability</CardTitle>
                  <CardDescription>
                    Let the factory know immediately if this spare part is ready for pickup.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      type="button"
                      size="lg"
                      variant={choice === "available" ? "default" : "outline"}
                      className={
                        choice === "available"
                          ? "bg-emerald-700 hover:bg-emerald-800"
                          : "border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                      }
                      onClick={() => setChoice("available")}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      HAVE IT
                    </Button>
                    <Button
                      type="button"
                      size="lg"
                      variant={choice === "unavailable" ? "destructive" : "outline"}
                      onClick={() => setChoice("unavailable")}
                    >
                      <XCircle className="h-4 w-4" />
                      DON&apos;T HAVE IT
                    </Button>
                  </div>

                  {choice === "available" && (
                    <div className="space-y-3 rounded-md border bg-slate-50 p-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label htmlFor="availQty">Available Qty</Label>
                          <Input
                            id="availQty"
                            type="number"
                            min={1}
                            value={availableQuantity}
                            onChange={(e) => setAvailableQuantity(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="unitPrice">Unit Price (INR)</Label>
                          <Input
                            id="unitPrice"
                            type="number"
                            min={0}
                            step="0.01"
                            placeholder="e.g. 420"
                            value={unitPrice}
                            onChange={(e) => setUnitPrice(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded border bg-white px-3 py-2 text-xs">
                        <span className="text-slate-500">
                          Total Quote ({billQty} pcs)
                        </span>
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {formatCurrency(Number.isFinite(computedTotal) ? computedTotal : 0)}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="pickupTime">Pickup Readiness Time</Label>
                        <Input
                          id="pickupTime"
                          placeholder="e.g. Ready in 30 mins / Today 4 PM"
                          value={pickupTime}
                          onChange={(e) => setPickupTime(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  {choice && (
                    <>
                      <div className="space-y-1">
                        <Label htmlFor="remarks">Optional Remarks</Label>
                        <Textarea
                          id="remarks"
                          placeholder="Brand/make in stock, counter gate details, GST note..."
                          value={remarks}
                          onChange={(e) => setRemarks(e.target.value)}
                        />
                      </div>

                      <Button
                        type="button"
                        className="w-full"
                        disabled={submitMutation.isPending}
                        onClick={() => submitMutation.mutate()}
                      >
                        {submitMutation.isPending ? "Submitting..." : "Submit Response"}
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
