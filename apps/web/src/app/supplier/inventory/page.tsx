"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  ApiClientError,
  deleteSupplierInventory,
  listSupplierInventory,
  patchSupplierInventory,
  upsertSupplierInventory,
} from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { formatCurrency } from "@/lib/utils";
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
import { Input, Label } from "@/components/ui/input";
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function SupplierInventoryPage() {
  const queryClient = useQueryClient();
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["supplier", "admin"]);

  const [partNumber, setPartNumber] = React.useState("");
  const [partName, setPartName] = React.useState("");
  const [manufacturer, setManufacturer] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [equivalentPartNumber, setEquivalentPartNumber] = React.useState("");
  const [quantityAvailable, setQuantityAvailable] = React.useState("10");
  const [unitPrice, setUnitPrice] = React.useState("450");

  const inventoryQuery = useQuery({
    queryKey: ["supplier-inventory"],
    queryFn: listSupplierInventory,
    enabled: isAuthorized,
  });

  const addMutation = useMutation({
    mutationFn: () =>
      upsertSupplierInventory({
        partNumber,
        partName,
        manufacturer,
        category,
        equivalentPartNumber: equivalentPartNumber || undefined,
        quantityAvailable: Number(quantityAvailable),
        unitPrice: Number(unitPrice),
        currency: "INR",
      }),
    onSuccess: () => {
      setPartNumber("");
      setPartName("");
      setManufacturer("");
      setCategory("");
      setEquivalentPartNumber("");
      queryClient.invalidateQueries({ queryKey: ["supplier-inventory"] });
      toast.success("Inventory item saved");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed saving inventory");
    },
  });

  const patchMutation = useMutation({
    mutationFn: ({ id, qty }: { id: string; qty: number }) =>
      patchSupplierInventory(id, { quantityAvailable: Math.max(0, qty) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-inventory"] });
      toast.success("Stock updated");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSupplierInventory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-inventory"] });
      toast.success("Item removed");
    },
  });

  if (authLoading || !isAuthorized) return null;

  return (
    <WorkspaceShell
      title="Inventory & Spare Parts"
      subtitle="Add spare parts, maintain live stock quantities, and register equivalent part numbers."
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader className="border-b pb-4">
            <CardTitle>Add or Update Spare Part</CardTitle>
            <CardDescription>
              Existing catalog parts match automatically by part number.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addMutation.mutate();
              }}
              className="space-y-3"
            >
              <div className="space-y-1">
                <Label htmlFor="pn">Part Number</Label>
                <Input
                  id="pn"
                  required
                  placeholder="SKF-6205-2RS1"
                  className="font-mono"
                  value={partNumber}
                  onChange={(e) => setPartNumber(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pname">Part Name</Label>
                <Input
                  id="pname"
                  required
                  placeholder="Deep Groove Ball Bearing 6205-2RS1"
                  value={partName}
                  onChange={(e) => setPartName(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="mfg">Manufacturer</Label>
                  <Input
                    id="mfg"
                    placeholder="SKF"
                    value={manufacturer}
                    onChange={(e) => setManufacturer(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cat">Category</Label>
                  <Input
                    id="cat"
                    placeholder="Bearings"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="eq">Equivalent Part # (Optional)</Label>
                <Input
                  id="eq"
                  placeholder="e.g. FAG-6205-2RSR"
                  className="font-mono"
                  value={equivalentPartNumber}
                  onChange={(e) => setEquivalentPartNumber(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="qty">Stock Qty</Label>
                  <Input
                    id="qty"
                    type="number"
                    min={0}
                    required
                    value={quantityAvailable}
                    onChange={(e) => setQuantityAvailable(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="price">Unit Price (INR)</Label>
                  <Input
                    id="price"
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={addMutation.isPending}>
                <Plus className="h-4 w-4" />
                {addMutation.isPending ? "Saving..." : "Save to Inventory"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader className="border-b pb-4">
            <CardTitle>Current Stock Catalog</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {inventoryQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (inventoryQuery.data?.length ?? 0) === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No parts in inventory yet. Add your first SKU on the left.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Part #</TableHead>
                    <TableHead>Part Name</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Unit Price</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inventoryQuery.data!.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p className="font-mono text-xs font-semibold">{item.partNumber}</p>
                        {item.equivalentParts && item.equivalentParts.length > 0 && (
                          <p className="text-[10px] text-slate-500">
                            Eq: {item.equivalentParts.join(", ")}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-medium text-slate-900">{item.partName}</p>
                        <Badge variant="outline" className="mt-0.5 text-[10px]">
                          {item.manufacturer || item.category || "Industrial"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 w-6 p-0"
                            onClick={() =>
                              patchMutation.mutate({
                                id: item.id,
                                qty: item.quantityAvailable - 1,
                              })
                            }
                          >
                            -
                          </Button>
                          <span className="w-8 text-center font-mono text-xs font-semibold">
                            {item.quantityAvailable}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 w-6 p-0"
                            onClick={() =>
                              patchMutation.mutate({
                                id: item.id,
                                qty: item.quantityAvailable + 1,
                              })
                            }
                          >
                            +
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatCurrency(item.unitPrice, item.currency)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-600"
                          onClick={() => deleteMutation.mutate(item.id)}
                        >
                          <Trash2 className="h-4 w-4" />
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
