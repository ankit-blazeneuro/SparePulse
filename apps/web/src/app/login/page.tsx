"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { LogIn } from "lucide-react";
import { toast } from "sonner";
import { ApiClientError, loginAccount } from "@/lib/api";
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

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  {
    label: "Factory (Bharat Forgings)",
    email: "procurement@bharatforge-chakan.example.com",
    password: "SparePulseDemo123!",
  },
  {
    label: "Supplier (Sahyadri Bearings)",
    email: "sales@sahyadribearings.example.com",
    password: "SparePulseDemo123!",
  },
  {
    label: "Admin (Platform Ops)",
    email: "admin@sparepulse.io",
    password: "SparePulseDemo123!",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: loginAccount,
    onSuccess: (session) => {
      setSession(session);
      toast.success("Signed in successfully");
      const target =
        session.user.role === "supplier"
          ? "/supplier"
          : session.user.role === "admin"
            ? "/admin"
            : "/factory";
      router.push(target);
    },
    onError: (err) => {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to sign in");
    },
  });

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="mb-6 flex items-center gap-2">
        <AppLogoIcon className="h-6 w-6 text-slate-900" />
        <Link href="/" className="text-lg font-semibold tracking-tight text-slate-900">
          SparePulse
        </Link>
      </div>

      <Card className="w-full max-w-md bg-white">
        <CardHeader>
          <CardTitle>Sign in to your workspace</CardTitle>
          <CardDescription>
            Access Factory procurement, Supplier inventory & quotes, or Admin operations.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form
            onSubmit={form.handleSubmit((vals) => loginMutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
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

            <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
              <LogIn className="h-4 w-4" />
              {loginMutation.isPending ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <div className="border-t pt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              Seeded Demo Accounts
            </p>
            <div className="grid gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <Button
                  key={acc.email}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-between text-xs"
                  onClick={() => {
                    form.setValue("email", acc.email);
                    form.setValue("password", acc.password);
                  }}
                >
                  <span>{acc.label}</span>
                  <span className="font-mono text-[10px] text-slate-400">Fill</span>
                </Button>
              ))}
            </div>
          </div>

          <p className="text-center text-xs text-slate-500">
            Need a new plant or supplier account?{" "}
            <Link href="/register" className="font-medium text-slate-900 underline">
              Register here
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
