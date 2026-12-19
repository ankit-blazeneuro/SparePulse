"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import {
  Activity,
  ArrowUpRight,
  Clock,
  FilePlus2,
  MapPin,
  PackageCheck,
  TrendingUp,
} from "lucide-react";
import { getFactoryAnalytics, listRequests } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { formatCurrency } from "@/lib/utils";
import { WorkspaceShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function formatDuration(sec: number | null) {
  if (sec === null || sec === undefined) return "—";
  if (sec < 60) return `${Math.round(sec)}s`;
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins}m`;
  return `${(mins / 60).toFixed(1)}h`;
}

const chartConfig = {
  matches: {
    label: "Matched Suppliers",
    color: "hsl(var(--chart-1))",
  },
  responses: {
    label: "Supplier Quotes",
    color: "hsl(var(--chart-3))",
  },
} satisfies ChartConfig;

export default function FactoryDashboardPage() {
  const { isAuthorized, isLoading: authLoading } = useRequireRole([
    "factory",
    "admin",
  ]);

  const analyticsQuery = useQuery({
    queryKey: ["factory-analytics"],
    queryFn: getFactoryAnalytics,
    enabled: isAuthorized,
  });

  const requestsQuery = useQuery({
    queryKey: ["factory-requests"],
    queryFn: listRequests,
    enabled: isAuthorized,
  });

  const chartData = React.useMemo(() => {
    const reqs = requestsQuery.data ?? [];
    if (reqs.length === 0) return [];
    return reqs
      .slice(0, 12)
      .reverse()
      .map((r) => ({
        label: r.partNumber.slice(0, 12),
        matches: r.matchCount ?? 0,
        responses: r.responseCount ?? 0,
      }));
  }, [requestsQuery.data]);

  if (authLoading || !isAuthorized) {
    return (
      <div className="p-8">
        <Skeleton className="h-10 w-64" />
      </div>
    );
  }

  const a = analyticsQuery.data;

  return (
    <WorkspaceShell
      title="Factory Procurement Dashboard"
      subtitle="Monitor breakdown requests, supplier response velocity, and downtime savings."
      actions={
        <Button asChild size="sm">
          <Link href="/factory/requests/new">
            <FilePlus2 className="h-4 w-4" />
            New Spare-Part Request
          </Link>
        </Button>
      }
    >
      <div className="space-y-6">
        {/* dashboard-01 Section Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="bg-gradient-to-t from-primary/10 to-card">
            <CardHeader className="relative pb-2">
              <CardDescription>Total Requests</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums lg:text-3xl">
                {analyticsQuery.isLoading ? "…" : (a?.totalRequests ?? 0)}
              </CardTitle>
              <div className="absolute right-4 top-4">
                <Badge variant="outline" className="gap-1">
                  <Activity className="size-3" />
                  Live
                </Badge>
              </div>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {a?.requestsFulfilled ?? 0} confirmed &amp; fulfilled
              </span>
              <span>Active breakdown sourcing</span>
            </CardFooter>
          </Card>

          <Card className="bg-gradient-to-t from-primary/10 to-card">
            <CardHeader className="relative pb-2">
              <CardDescription>Avg First Response</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums lg:text-3xl">
                {analyticsQuery.isLoading
                  ? "…"
                  : formatDuration(a?.avgTimeToFirstResponseSeconds ?? null)}
              </CardTitle>
              <div className="absolute right-4 top-4">
                <Badge variant="outline" className="gap-1">
                  <Clock className="size-3" />
                  {(a?.supplierResponseRate ?? 0).toFixed(0)}%
                </Badge>
              </div>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {a?.totalResponsesReceived ?? 0}/{a?.totalSuppliersContacted ?? 0}{" "}
                quotes received
              </span>
              <span>Supplier reply velocity</span>
            </CardFooter>
          </Card>

          <Card className="bg-gradient-to-t from-primary/10 to-card">
            <CardHeader className="relative pb-2">
              <CardDescription>Avg Supplier Distance</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums lg:text-3xl">
                {analyticsQuery.isLoading
                  ? "…"
                  : a?.avgSupplierDistanceKm != null
                    ? `${a.avgSupplierDistanceKm.toFixed(1)} km`
                    : "—"}
              </CardTitle>
              <div className="absolute right-4 top-4">
                <Badge variant="outline" className="gap-1">
                  <MapPin className="size-3" />
                  Radius
                </Badge>
              </div>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {a?.totalSuppliersContacted ?? 0} suppliers contacted
              </span>
              <span>Via WhatsApp dispatch</span>
            </CardFooter>
          </Card>

          <Card className="bg-gradient-to-t from-primary/10 to-card">
            <CardHeader className="relative pb-2">
              <CardDescription>Est. Downtime Saved</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums lg:text-3xl">
                {analyticsQuery.isLoading
                  ? "…"
                  : a?.estimatedDowntimeSavedAmount != null
                    ? formatCurrency(a.estimatedDowntimeSavedAmount)
                    : "Baseline Needed"}
              </CardTitle>
              <div className="absolute right-4 top-4">
                <Badge variant="outline" className="gap-1">
                  <TrendingUp className="size-3" />
                  ROI
                </Badge>
              </div>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1 text-xs text-muted-foreground">
              {a?.downtimeCostPerHour != null && a.downtimeCostPerHour > 0 ? (
                <span>
                  vs {a.baselineManualSourcingHours}h baseline @{" "}
                  {formatCurrency(a.downtimeCostPerHour)}/hr
                </span>
              ) : (
                <Link href="/factory/settings" className="underline">
                  Configure downtime cost baseline
                </Link>
              )}
            </CardFooter>
          </Card>
        </div>

        {/* dashboard-01 Interactive Area Chart */}
        {chartData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Match &amp; Quote Velocity</CardTitle>
              <CardDescription>
                Matched suppliers vs. live quotes across recent procurement requests
              </CardDescription>
            </CardHeader>
            <CardContent className="px-2 pt-2 sm:px-6">
              <ChartContainer
                config={chartConfig}
                className="aspect-auto h-[220px] w-full"
              >
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="fillMatches" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="var(--color-matches)"
                        stopOpacity={0.7}
                      />
                      <stop
                        offset="95%"
                        stopColor="var(--color-matches)"
                        stopOpacity={0.05}
                      />
                    </linearGradient>
                    <linearGradient id="fillResponses" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="var(--color-responses)"
                        stopOpacity={0.5}
                      />
                      <stop
                        offset="95%"
                        stopColor="var(--color-responses)"
                        stopOpacity={0.05}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                  />
                  <ChartTooltip
                    cursor={false}
                    content={<ChartTooltipContent indicator="dot" />}
                  />
                  <Area
                    dataKey="matches"
                    type="monotone"
                    fill="url(#fillMatches)"
                    stroke="var(--color-matches)"
                    strokeWidth={2}
                  />
                  <Area
                    dataKey="responses"
                    type="monotone"
                    fill="url(#fillResponses)"
                    stroke="var(--color-responses)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ChartContainer>
            </CardContent>
          </Card>
        )}

        {/* Active & Recent Requests */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
            <div>
              <CardTitle>Recent Procurement Requests</CardTitle>
              <CardDescription>
                Open any request to dispatch WhatsApp links, monitor live quotes, or confirm a
                supplier.
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/factory/history">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-4">
            {requestsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : (requestsQuery.data?.length ?? 0) === 0 ? (
              <div className="flex flex-col items-center py-10 text-center">
                <PackageCheck className="h-8 w-8 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">
                  No spare-part requests yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Create your first request to find nearby verified stockists.
                </p>
                <Button asChild size="sm" className="mt-4">
                  <Link href="/factory/requests/new">Create Request</Link>
                </Button>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Part</TableHead>
                    <TableHead>Urgency</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Matches / Quotes</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requestsQuery.data!.slice(0, 8).map((req) => (
                    <TableRow key={req.id}>
                      <TableCell>
                        <p className="font-mono text-xs font-semibold">
                          {req.partNumber}
                        </p>
                        <p className="max-w-[220px] truncate text-xs text-muted-foreground">
                          {req.partName}
                        </p>
                      </TableCell>
                      <TableCell>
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
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            req.status === "confirmed"
                              ? "success"
                              : req.status === "responded"
                                ? "info"
                                : "secondary"
                          }
                        >
                          {req.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {req.quantity}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {req.matchCount ?? 0} / {req.responseCount ?? 0}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/factory/requests/${req.id}`}>
                            Open
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
