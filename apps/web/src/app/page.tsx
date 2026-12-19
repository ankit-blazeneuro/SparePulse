"use client";

import Link from "next/link";
import { ArrowRight, Building2, Truck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { AppLogoIcon } from "@/components/app-logo";
import GradientASCII from "@/components/GradientASCII";

export default function LandingPage() {
  const { user } = useAuth();

  const workspaceHref =
    user?.role === "supplier"
      ? "/supplier"
      : user?.role === "admin"
        ? "/admin"
        : "/factory";

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-50">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
      >
        <GradientASCII
          colors={["#1e3fd8", "#f6f8ff", "#a5d8ff", "#38bdf8"]}
          shape="horizon"
          characters=" =+xX0S8#@"
          cellSize={18}
          density={0.8}
          mouseInteraction
          clickEffect="wave"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/30 to-slate-950/80" />
      </div>

      <div className="relative z-10 px-4 pt-4 sm:px-6 lg:px-8">
        <header className="mx-auto flex h-16 max-w-7xl items-center justify-between rounded-full border border-white/15 bg-slate-950/50 px-5 shadow-lg backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-2.5">
            <AppLogoIcon className="h-6 w-6 text-white" />
            <span className="text-base font-semibold tracking-tight text-white">
              SparePulse
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            {user ? (
              <Button asChild size="sm">
                <Link href={workspaceHref}>
                  Open {user.role.charAt(0).toUpperCase() + user.role.slice(1)} Workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : (
              <>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="border-white/20 bg-white/5 text-slate-100 hover:bg-white/10 hover:text-white"
                >
                  <Link href="/login">Sign In</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">Register Organization</Link>
                </Button>
              </>
            )}
          </div>
        </header>
      </div>

      <main className="relative z-10 mx-auto flex min-h-[calc(100vh-5rem)] max-w-7xl items-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-5xl space-y-6">
          <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-white uppercase sm:text-6xl lg:text-7xl">
            SOURCE CRITICAL SPARE PARTS FROM NEARBY VERIFIED STOCKISTS IN MINUTES.
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-slate-300 sm:text-xl">
            Match factory breakdowns with nearby verified stockists and confirm critical parts in
            one tap via WhatsApp.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild size="lg">
              <Link href="/register?role=factory">
                <Building2 className="h-4 w-4" />
                Register Factory
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="border-white/20 bg-white/5 text-white backdrop-blur-sm hover:bg-white/10 hover:text-white"
            >
              <Link href="/register?role=supplier">
                <Truck className="h-4 w-4" />
                Register Supplier
              </Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              size="lg"
              className="text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <Link href="/login">
                Sign in with existing account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
