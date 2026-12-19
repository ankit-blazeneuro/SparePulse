"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { Building2, Truck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { ApiClientError, registerAccount } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AppLogoIcon } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";

const registerSchema = z.object({
  role: z.enum(["factory", "supplier"]),
  email: z.string().email("Enter a valid work email"),
  password: z.string().min(8, "Minimum 8 characters"),
  organizationName: z.string().trim().min(2, "Required (min 2 chars)").max(160),
  address: z.string().trim().min(5, "Enter full street/MIDC address").max(300),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  phone: z.string().trim().min(7, "Enter valid phone/WhatsApp number").max(25),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useAuth();

  const initialRole = searchParams.get("role") === "supplier" ? "supplier" : "factory";

  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: initialRole,
      email: "",
      password: "",
      organizationName: "",
      address: "",
      latitude: 18.7606,
      longitude: 73.8636,
      phone: "+91",
    },
  });

  const role = form.watch("role");

  const registerMutation = useMutation({
    mutationFn: registerAccount,
    onSuccess: (session) => {
      setSession(session);
      toast.success("Account created");
      router.push(session.user.role === "supplier" ? "/supplier" : "/factory");
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Registration failed");
    },
  });

  return (
    <Card className="w-full max-w-lg bg-white">
      <CardHeader>
        <CardTitle>Register your industrial account</CardTitle>
        <CardDescription>
          Onboard as a manufacturing plant or a spare-part supplier.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit((vals) => registerMutation.mutate(vals))}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => form.setValue("role", "factory")}
              className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium transition-colors ${
                role === "factory"
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Building2 className="h-4 w-4" />
              Factory Plant
            </button>
            <button
              type="button"
              onClick={() => form.setValue("role", "supplier")}
              className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium transition-colors ${
                role === "supplier"
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Truck className="h-4 w-4" />
              Supplier / Stockist
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="email">Work Email</Label>
              <Input id="email" type="email" {...form.register("email")} />
              {form.formState.errors.email && (
                <p className="text-xs text-rose-600">{form.formState.errors.email.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" {...form.register("password")} />
              {form.formState.errors.password && (
                <p className="text-xs text-rose-600">{form.formState.errors.password.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="organizationName">
              {role === "factory" ? "Factory / Organization Name" : "Supplier Business Name"}
            </Label>
            <Input
              id="organizationName"
              placeholder={
                role === "factory"
                  ? "e.g. Precision Forgings Chakan"
                  : "e.g. Apex Bearings & Seals"
              }
              {...form.register("organizationName")}
            />
            {form.formState.errors.organizationName && (
              <p className="text-xs text-rose-600">
                {form.formState.errors.organizationName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone / WhatsApp Number (with country code)</Label>
            <Input id="phone" placeholder="+919822011101" {...form.register("phone")} />
            {form.formState.errors.phone && (
              <p className="text-xs text-rose-600">{form.formState.errors.phone.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="address">Industrial Address</Label>
            <Input
              id="address"
              placeholder="Plot B-14, MIDC Chakan Phase II, Pune 410501"
              {...form.register("address")}
            />
            {form.formState.errors.address && (
              <p className="text-xs text-rose-600">{form.formState.errors.address.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="latitude">Latitude</Label>
              <Input id="latitude" type="number" step="0.0001" {...form.register("latitude")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="longitude">Longitude</Label>
              <Input id="longitude" type="number" step="0.0001" {...form.register("longitude")} />
            </div>
          </div>

          {role === "supplier" && (
            <p className="rounded-md border bg-slate-50 px-3 py-2 text-xs text-slate-600">
              New suppliers start in <span className="font-semibold">pending</span> verification
              until approved by a platform administrator. You can populate your inventory
              immediately after registering.
            </p>
          )}

          <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
            <UserPlus className="h-4 w-4" />
            {registerMutation.isPending ? "Creating account..." : "Create Account"}
          </Button>

          <p className="text-center text-xs text-slate-500">
            Already registered?{" "}
            <Link href="/login" className="font-medium text-slate-900 underline">
              Sign in
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="mb-6 flex items-center gap-2">
        <AppLogoIcon className="h-6 w-6 text-slate-900" />
        <Link href="/" className="text-lg font-semibold tracking-tight text-slate-900">
          SparePulse
        </Link>
      </div>
      <React.Suspense fallback={<div className="text-sm text-slate-500">Loading...</div>}>
        <RegisterFormContent />
      </React.Suspense>
    </div>
  );
}
