"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  Boxes,
  Building2,
  FilePlus2,
  History,
  Inbox,
  LayoutDashboard,
  LogOut,
  MoreVertical,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { getApiHealth } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AppLogoIcon } from "@/components/app-logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const FACTORY_NAV: NavItem[] = [
  { href: "/factory", label: "Dashboard", icon: LayoutDashboard },
  { href: "/factory/requests/new", label: "Create Request", icon: FilePlus2 },
  { href: "/factory/history", label: "Request History", icon: History },
  { href: "/factory/settings", label: "Organization Settings", icon: Settings },
];

const SUPPLIER_NAV: NavItem[] = [
  { href: "/supplier", label: "Overview", icon: LayoutDashboard },
  { href: "/supplier/requests", label: "Incoming Requests", icon: Inbox },
  { href: "/supplier/inventory", label: "Inventory & Parts", icon: Boxes },
  { href: "/supplier/profile", label: "Business Profile", icon: Building2 },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview & Analytics", icon: BarChart3 },
  { href: "/admin#suppliers", label: "Suppliers", icon: UserCheck },
  { href: "/admin#factories", label: "Factories", icon: Building2 },
  { href: "/admin#requests", label: "Requests", icon: ShieldCheck },
  { href: "/admin#reports", label: "Moderation Reports", icon: ShieldAlert },
];

export function WorkspaceShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, signOut } = useAuth();

  const healthQuery = useQuery({
    queryKey: ["api-health"],
    queryFn: getApiHealth,
    refetchInterval: 30_000,
    retry: false,
  });

  const navItems =
    user?.role === "supplier"
      ? SUPPLIER_NAV
      : user?.role === "admin"
        ? ADMIN_NAV
        : FACTORY_NAV;

  const roleLabel =
    user?.role === "supplier"
      ? "Supplier Portal"
      : user?.role === "admin"
        ? "Platform Admin"
        : "Factory Operations";

  const initials = (user?.email?.slice(0, 2) || "SP").toUpperCase();

  return (
    <SidebarProvider>
      <Sidebar variant="inset" collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <Link href="/">
                  <div className="flex aspect-square size-8 items-center justify-center rounded-[6px] bg-[linear-gradient(180deg,#BCEF7A_0%,#ABE762_55%,#96D949_100%)] text-primary-foreground shadow-[0px_0.5px_1.5px_rgba(17,24,39,0.18),inset_0px_0.8px_0px_-0.25px_rgba(255,255,255,0.55)]">
                    <AppLogoIcon className="size-4" />
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">SparePulse</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {roleLabel}
                    </span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    (item.href !== "/factory" &&
                      item.href !== "/supplier" &&
                      item.href !== "/admin" &&
                      pathname.startsWith(item.href));
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        tooltip={item.label}
                        className={
                          active
                            ? "rounded-full px-3.5 group-data-[collapsible=icon]:!px-2 select-none touch-manipulation border-0 !bg-[linear-gradient(180deg,#BCEF7A_0%,#ABE762_55%,#96D949_100%)] bg-origin-border !text-primary-foreground font-semibold shadow-[0px_0.5px_1.5px_rgba(17,24,39,0.18),inset_0px_0.8px_0px_-0.25px_rgba(255,255,255,0.55)] hover:brightness-105 focus-visible:shadow-[inset_0px_0.8px_0px_-0.25px_rgba(255,255,255,0.55),0px_0.5px_1.5px_rgba(17,24,39,0.18),0px_0px_0px_3.5px_rgba(171,231,98,0.55)]"
                            : "rounded-full px-3.5 group-data-[collapsible=icon]:!px-2 select-none touch-manipulation"
                        }
                      >
                        <Link href={item.href}>
                          <Icon className="ml-0.5 size-4 group-data-[collapsible=icon]:ml-0" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup className="mt-auto group-data-[collapsible=icon]:hidden">
            <SidebarGroupContent>
              <div className="rounded-lg border bg-card p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Activity className="size-3.5" />
                    API &amp; Neon
                  </span>
                  {healthQuery.isLoading ? (
                    <Badge variant="outline">Checking</Badge>
                  ) : healthQuery.isError ? (
                    <Badge variant="danger">Offline</Badge>
                  ) : (
                    <Badge variant="success">Live</Badge>
                  )}
                </div>
              </div>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <Avatar className="h-8 w-8 rounded-lg">
                      <AvatarFallback className="rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-medium">{roleLabel}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {user?.email ?? "Signed in"}
                      </span>
                    </div>
                    <MoreVertical className="ml-auto size-4" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
                  side="right"
                  align="end"
                  sideOffset={4}
                >
                  <DropdownMenuLabel className="p-0 font-normal">
                    <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                      <Avatar className="h-8 w-8 rounded-lg">
                        <AvatarFallback className="rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="grid flex-1 text-left text-sm leading-tight">
                        <span className="truncate font-medium">{roleLabel}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {user?.email}
                        </span>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => signOut()}>
                    <LogOut className="mr-2 size-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4 transition-[width,height] ease-linear lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mx-1 h-4" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight">
                {title}
              </h1>
            </div>
          </div>
          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {actions}
            </div>
          )}
        </header>

        <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
          {subtitle && (
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          )}
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
