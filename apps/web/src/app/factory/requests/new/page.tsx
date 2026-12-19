"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ImagePlus, Search, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  ApiClientError,
  createProcurementRequest,
  getFactoryProfile,
  identifyPartFromImage,
  searchParts,
  uploadPartImage,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const schema = z.object({
  partNumber: z.string().trim().min(2, "Min 2 chars").max(100),
  partName: z.string().trim().min(2, "Min 2 chars").max(180),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  urgency: z.enum(["normal", "high", "critical"]),
  locationLabel: z.string().trim().max(240).optional(),
  description: z.string().trim().max(2000).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function NewFactoryRequestPage() {
  const router = useRouter();
  const { isAuthorized, isLoading: authLoading } = useRequireRole(["factory", "admin"]);

  const [showSuggestions, setShowSuggestions] = React.useState(false);
  const [imageUrl, setImageUrl] = React.useState<string | null>(null);
  const [aiCandidate, setAiCandidate] = React.useState<{
    partNumber: string;
    partName: string;
    manufacturer: string;
    confidence: number;
  } | null>(null);

  const profileQuery = useQuery({
    queryKey: ["factory-profile"],
    queryFn: getFactoryProfile,
    enabled: isAuthorized,
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      partNumber: "",
      partName: "",
      quantity: 2,
      urgency: "critical",
      locationLabel: "",
      description: "",
    },
  });

  React.useEffect(() => {
    if (profileQuery.data && !form.getValues("locationLabel")) {
      form.setValue("locationLabel", profileQuery.data.address);
    }
  }, [profileQuery.data, form]);

  const partNumberVal = form.watch("partNumber");
  const searchQuery = useQuery({
    queryKey: ["parts-search", partNumberVal],
    queryFn: () => searchParts(partNumberVal),
    enabled: isAuthorized && showSuggestions && partNumberVal.trim().length >= 1,
  });

  const uploadMutation = useMutation({
    mutationFn: uploadPartImage,
    onSuccess: (res) => {
      setImageUrl(res.upload.url);
      toast.success("Part photograph uploaded to Vercel Blob");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Image upload failed");
    },
  });

  const identifyMutation = useMutation({
    mutationFn: () => identifyPartFromImage(imageUrl!),
    onSuccess: (res) => {
      setAiCandidate(res.candidate);
      toast.info("Extracted candidate markings — please review and verify before submitting");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "AI extraction unavailable");
    },
  });

  const createMutation = useMutation({
    mutationFn: (vals: FormValues) =>
      createProcurementRequest({
        partNumber: vals.partNumber,
        partName: vals.partName,
        quantity: vals.quantity,
        urgency: vals.urgency,
        locationLabel: vals.locationLabel || profileQuery.data?.address,
        latitude: profileQuery.data?.latitude,
        longitude: profileQuery.data?.longitude,
        description: vals.description,
        imageUrl,
      }),
    onSuccess: (data) => {
      toast.success(`Matched ${data.matches.length} nearby supplier(s)`);
      router.push(`/factory/requests/${data.request.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to create request");
    },
  });

  if (authLoading || !isAuthorized) return null;

  return (
    <WorkspaceShell
      title="Create Spare-Part Request"
      subtitle="Submit a part number and urgency to match nearby verified suppliers immediately."
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="border-b pb-4">
            <CardTitle>Part & Breakdown Details</CardTitle>
            <CardDescription>
              Exact, normalized, equivalent, and fuzzy matching execute automatically on submit.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <form
              onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))}
              className="space-y-4"
            >
              <div className="relative space-y-1.5">
                <Label htmlFor="partNumber">Part Number</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    id="partNumber"
                    placeholder="e.g. SKF-6205-2RS1"
                    className="pl-8 font-mono"
                    autoComplete="off"
                    {...form.register("partNumber")}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                  />
                </div>
                {showSuggestions && (searchQuery.data?.length ?? 0) > 0 && (
                  <div className="absolute z-20 mt-1 max-h-52 w-full overflow-auto rounded-md border bg-white p-1 shadow-lg">
                    {searchQuery.data!.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className="flex w-full items-start justify-between rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          form.setValue("partNumber", item.partNumber, { shouldValidate: true });
                          form.setValue("partName", item.name, { shouldValidate: true });
                          setShowSuggestions(false);
                        }}
                      >
                        <div>
                          <p className="font-mono font-semibold text-slate-900">
                            {item.partNumber}
                          </p>
                          <p className="text-slate-600">{item.name}</p>
                        </div>
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          {item.manufacturer}
                        </Badge>
                      </button>
                    ))}
                  </div>
                )}
                {form.formState.errors.partNumber && (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.partNumber.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="partName">Part Name</Label>
                <Input
                  id="partName"
                  placeholder="e.g. Deep Groove Ball Bearing 6205-2RS1"
                  {...form.register("partName")}
                />
                {form.formState.errors.partName && (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.partName.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="quantity">Required Qty</Label>
                  <Input id="quantity" type="number" min={1} {...form.register("quantity")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="urgency">Urgency</Label>
                  <Select
                    value={form.watch("urgency")}
                    onValueChange={(value) =>
                      form.setValue("urgency", value as FormValues["urgency"], {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger id="urgency">
                      <SelectValue placeholder="Select urgency" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="critical">Critical (Line Down)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="locationLabel">Factory / Pickup Location</Label>
                <Input id="locationLabel" {...form.register("locationLabel")} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="description">Additional Technical Description</Label>
                <Textarea
                  id="description"
                  placeholder="Machine line, seal specification, voltage/bore notes..."
                  {...form.register("description")}
                />
              </div>

              <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                <Send className="h-4 w-4" />
                {createMutation.isPending
                  ? "Matching Nearby Suppliers..."
                  : "Submit Request & Find Suppliers"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Optional Part Photo Upload + AI Identification (Phase 6) */}
        <Card className="lg:col-span-5">
          <CardHeader className="border-b pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <ImagePlus className="h-4 w-4" />
              Part Photograph (Optional)
            </CardTitle>
            <CardDescription>
              Upload a photo of the damaged part or nameplate. AI extraction suggestions always
              require your manual verification before matching.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadMutation.isPending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadMutation.mutate(f);
              }}
            />

            {imageUrl && (
              <div className="space-y-3">
                <img
                  src={imageUrl}
                  alt="Uploaded spare part"
                  className="max-h-52 w-full rounded-md border object-cover"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={identifyMutation.isPending}
                  onClick={() => identifyMutation.mutate()}
                >
                  <Sparkles className="h-4 w-4" />
                  {identifyMutation.isPending
                    ? "Extracting Markings..."
                    : "Extract Part Number via Vision AI"}
                </Button>
              </div>
            )}

            {aiCandidate && (
              <div className="space-y-2 rounded-md border border-sky-200 bg-sky-50 p-3 text-xs text-sky-950">
                <p className="font-semibold">
                  AI Suggestion ({Math.round(aiCandidate.confidence * 100)}% confidence — Verify
                  before submitting)
                </p>
                <p>
                  Part #: <span className="font-mono">{aiCandidate.partNumber || "—"}</span>
                </p>
                <p>Name: {aiCandidate.partName || "—"}</p>
                <p>Manufacturer: {aiCandidate.manufacturer || "—"}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-1 bg-white"
                  onClick={() => {
                    if (aiCandidate.partNumber)
                      form.setValue("partNumber", aiCandidate.partNumber, { shouldValidate: true });
                    if (aiCandidate.partName)
                      form.setValue("partName", aiCandidate.partName, { shouldValidate: true });
                    toast.success("Copied AI suggestion into form — please verify accuracy");
                  }}
                >
                  Apply to Form &amp; Edit
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
