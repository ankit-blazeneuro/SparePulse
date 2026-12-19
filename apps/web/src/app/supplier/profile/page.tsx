"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { ApiClientError, getSupplierProfile, updateSupplierProfile } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { WorkspaceShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/table";

export default function SupplierProfilePage() {
  const queryClient = useQueryClient();
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["supplier", "admin"]);

  const profileQuery = useQuery({
    queryKey: ["supplier-profile"],
    queryFn: getSupplierProfile,
    enabled: isAuthorized,
  });

  const [businessName, setBusinessName] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [latitude, setLatitude] = React.useState("0");
  const [longitude, setLongitude] = React.useState("0");

  React.useEffect(() => {
    if (profileQuery.data) {
      setBusinessName(profileQuery.data.businessName);
      setAddress(profileQuery.data.address);
      setPhone(profileQuery.data.phone);
      setLatitude(String(profileQuery.data.latitude));
      setLongitude(String(profileQuery.data.longitude));
    }
  }, [profileQuery.data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      updateSupplierProfile({
        businessName,
        address,
        phone,
        latitude: Number(latitude),
        longitude: Number(longitude),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-profile"] });
      toast.success("Business profile updated");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed updating profile");
    },
  });

  if (authLoading || !isAuthorized) return null;

  return (
    <WorkspaceShell
      title="Supplier Business Profile"
      subtitle="Maintain your store location coordinates and WhatsApp contact number."
    >
      <Card className="max-w-2xl">
        <CardHeader className="border-b pb-4">
          <CardTitle>Business Details</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          {profileQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label>Business Name</Label>
                <Input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Store / Warehouse Address</Label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>WhatsApp Phone</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Latitude</Label>
                  <Input
                    type="number"
                    step="0.0001"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Longitude</Label>
                  <Input
                    type="number"
                    step="0.0001"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={updateMutation.isPending}>
                <Save className="h-4 w-4" />
                {updateMutation.isPending ? "Saving..." : "Save Business Profile"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </WorkspaceShell>
  );
}
