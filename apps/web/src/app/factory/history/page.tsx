"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, FilePlus2 } from "lucide-react";
import { listRequests } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { WorkspaceShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function FactoryHistoryPage() {
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["factory", "admin"]);

  const requestsQuery = useQuery({
    queryKey: ["factory-requests"],
    queryFn: listRequests,
    enabled: isAuthorized,
  });

  if (authLoading || !isAuthorized) return null;

  return (
    <WorkspaceShell
      title="Request History"
      subtitle="All breakdown and spare-part procurement requests for your plant."
      actions={
        <Button asChild>
          <Link href="/factory/requests/new">
            <FilePlus2 className="h-4 w-4" />
            New Request
          </Link>
        </Button>
      }
    >
      <Card>
        <CardHeader className="border-b pb-4">
          <CardTitle>All Requests</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {requestsQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Part</TableHead>
                  <TableHead>Urgency</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Matches</TableHead>
                  <TableHead className="text-right">Responses</TableHead>
                  <TableHead className="text-right">Created</TableHead>
                  <TableHead className="text-right">Open</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(requestsQuery.data ?? []).map((req) => (
                  <TableRow key={req.id}>
                    <TableCell>
                      <p className="font-mono text-xs font-semibold">{req.partNumber}</p>
                      <p className="text-xs text-slate-500">{req.partName}</p>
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
                      <Badge variant={req.status === "confirmed" ? "success" : "secondary"}>
                        {req.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{req.quantity}</TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {req.matchCount ?? 0}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {req.responseCount ?? 0}
                    </TableCell>
                    <TableCell className="text-right text-xs text-slate-500">
                      {new Date(req.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/factory/requests/${req.id}`}>
                          View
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
    </WorkspaceShell>
  );
}
