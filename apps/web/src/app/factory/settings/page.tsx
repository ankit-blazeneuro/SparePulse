"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { ApiClientError, getFactoryProfile, updateFactoryProfile } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { WorkspaceShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/table";

export default function FactorySettingsPage() {
  const queryClient = useQueryClient();
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["factory", "admin"]);

  const profileQuery = useQuery({
    queryKey: ["factory-profile"],
    queryFn: getFactoryProfile,
    enabled: isAuthorized,
  });

  const [organizationName, setOrganizationName] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [latitude, setLatitude] = React.useState("0");
  const [longitude, setLongitude] = React.useState("0");
  const [downtimeCostPerHour, setDowntimeCostPerHour] = React.useState("");
  const [baselineHours, setBaselineHours] = React.useState("4");

  React.useEffect(() => {
    if (profileQuery.data) {
      setOrganizationName(profileQuery.data.organizationName);
      setAddress(profileQuery.data.address);
      setPhone(profileQuery.data.phone);
      setLatitude(String(profileQuery.data.latitude));
      setLongitude(String(profileQuery.data.longitude));
      setDowntimeCostPerHour(
        profileQuery.data.downtimeCostPerHour != null
          ? String(profileQuery.data.downtimeCostPerHour)
          : "",
      );
      setBaselineHours(String(profileQuery.data.baselineManualSourcingHours));
    }
  }, [profileQuery.data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      updateFactoryProfile({
        organizationName,
        address,
        phone,
        latitude: Number(latitude),
        longitude: Number(longitude),
        downtimeCostPerHour:
          downtimeCostPerHour.trim() === "" ? null : Number(downtimeCostPerHour),
        baselineManualSourcingHours: Number(baselineHours),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["factory-profile"] });
      queryClient.invalidateQueries({ queryKey: ["factory-analytics"] });
      toast.success("Organization settings saved");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to save settings");
    },
  });

  if (authLoading || !isAuthorized) return null;

  return (
    <WorkspaceShell
      title="Factory Organization Settings"
      subtitle="Manage plant location coordinates and your downtime cost baseline for analytics."
    >
      <Card className="max-w-2xl">
        <CardHeader className="border-b pb-4">
          <CardTitle>Plant Profile &amp; Downtime Baseline</CardTitle>
          <CardDescription>
            Downtime savings are calculated strictly against this configured baseline.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {profileQuery.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="orgName">Organization Name</Label>
                <Input
                  id="orgName"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="address">Plant Address</Label>
                <Input
                  id="address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone</Label>
                  <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lat">Latitude</Label>
                  <Input
                    id="lat"
                    type="number"
                    step="0.0001"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lng">Longitude</Label>
                  <Input
                    id="lng"
                    type="number"
                    step="0.0001"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t pt-4">
                <div className="space-y-1.5">
                  <Label htmlFor="downtimeCost">Downtime Cost / Hour (INR)</Label>
                  <Input
                    id="downtimeCost"
                    type="number"
                    min={0}
                    placeholder="e.g. 45000"
                    value={downtimeCostPerHour}
                    onChange={(e) => setDowntimeCostPerHour(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="baselineHours">Manual Sourcing Baseline (Hours)</Label>
                  <Input
                    id="baselineHours"
                    type="number"
                    min={0}
                    step="0.5"
                    value={baselineHours}
                    onChange={(e) => setBaselineHours(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" disabled={updateMutation.isPending}>
                <Save className="h-4 w-4" />
                {updateMutation.isPending ? "Saving..." : "Save Settings"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </WorkspaceShell>
  );
}
