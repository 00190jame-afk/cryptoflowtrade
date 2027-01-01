import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminRole } from "@/hooks/useAdminRole";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Users, TrendingUp, Ticket, CreditCard, ArrowDownToLine,
  MessageSquare, LogOut, RefreshCw, Plus, Send, Check, X,
  DollarSign, Shield, Settings, BarChart3, Home, UserPlus,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { WalletManagerTab } from "@/components/deposit/WalletManagerTab";
import { DepositRequestsTab } from "@/components/deposit/DepositRequestsTab";
import { getInviteCodeBadgeVariant, getInviteCodeStatus } from "@/lib/invite-code-status";

const SuperAdminDashboard = () => {
  const { user, signOut } = useAuth();
  const { adminProfile } = useAdminRole();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("overview");
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [usersPage, setUsersPage] = useState(0);
  const [usersTotal, setUsersTotal] = useState(0);
  const USERS_PAGE_SIZE = 50;
  const [allTrades, setAllTrades] = useState<any[]>([]);
  const [admins, setAdmins] = useState<any[]>([]);
  const [tradeRules, setTradeRules] = useState<any[]>([]);
  const [inviteCodes, setInviteCodes] = useState<any[]>([]);
  const [rechargeCodes, setRechargeCodes] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [promoteAdminOpen, setPromoteAdminOpen] = useState(false);
  const [promoteAdminEmail, setPromoteAdminEmail] = useState("");
  const [promoteAdminRole, setPromoteAdminRole] = useState<"admin" | "super_admin">("admin");
  const [promotingAdmin, setPromotingAdmin] = useState(false);

  // Dialogs
  const [editingUser, setEditingUser] = useState<any>(null);
  const [balanceForm, setBalanceForm] = useState({ balance: 0, frozen: 0, on_hold: 0, description: "" });
  const [messageUser, setMessageUser] = useState<any>(null);
  const [messageText, setMessageText] = useState("");
  const [rechargeAmount, setRechargeAmount] = useState("");
  const [editingRule, setEditingRule] = useState<any>(null);
  const [ruleForm, setRuleForm] = useState({ min_stake: 0, max_stake: 0, profit_rate: 0 });
  const [passwordTarget, setPasswordTarget] = useState<{ user_id: string; email: string; label: string } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState<string | null>(null);

  // Stats
  const [stats, setStats] = useState({ totalUsers: 0, totalTrades: 0, totalBalance: 0, pendingWithdrawals: 0 });

  const fetchAllUsers = useCallback(async () => {
    const from = usersPage * USERS_PAGE_SIZE;
    const to = from + USERS_PAGE_SIZE - 1;
    const { data: profiles, count, error: profilesError } = await supabase
      .from("profiles")
      .select("user_id, email, full_name, created_at, registered_with_invite_code_id", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);
    if (profilesError) {
      toast({ title: "Could not load users", description: profilesError.message, variant: "destructive" });
      return;
    }
    setUsersTotal(count ?? 0);
    const ids = (profiles || []).map((p) => p.user_id);
    const registeredCodeIds = (profiles || [])
      .map((profile) => profile.registered_with_invite_code_id)
      .filter((id): id is string => !!id);
    const [balancesResult, registeredCodesResult, legacyCodesResult] = await Promise.all([
      ids.length
        ? supabase.from("user_balances").select("user_id, balance, frozen, on_hold").in("user_id", ids)
        : Promise.resolve({ data: [], error: null }),
      registeredCodeIds.length
        ? supabase.from("invite_codes").select("id, code, created_by, used_by, admin_name").in("id", registeredCodeIds)
        : Promise.resolve({ data: [], error: null }),
      ids.length
        ? supabase.from("invite_codes").select("id, code, created_by, used_by, admin_name").in("used_by", ids)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const queryError = balancesResult.error || registeredCodesResult.error || legacyCodesResult.error;
    if (queryError) {
      toast({ title: "Could not load user details", description: queryError.message, variant: "destructive" });
      return;
    }

    const balMap = new Map((balancesResult.data || []).map((balance) => [balance.user_id, balance]));
    const inviteById = new Map((registeredCodesResult.data || []).map((invite) => [invite.id, invite]));
    const inviteByUser = new Map<string, any>();
    (profiles || []).forEach((profile) => {
      const registeredCode = profile.registered_with_invite_code_id
        ? inviteById.get(profile.registered_with_invite_code_id)
        : undefined;
      if (registeredCode) inviteByUser.set(profile.user_id, registeredCode);
    });
    (legacyCodesResult.data || []).forEach((invite) => {
      if (invite.used_by && !inviteByUser.has(invite.used_by)) inviteByUser.set(invite.used_by, invite);
    });

    const ownerIds = [...new Set([...inviteByUser.values()].map((invite: any) => invite.created_by).filter(Boolean))];
    const { data: owners, error: ownersError } = ownerIds.length
      ? await supabase.from("admin_profiles").select("user_id, full_name, email").in("user_id", ownerIds)
      : { data: [], error: null };
    if (ownersError) {
      toast({ title: "Could not load admin names", description: ownersError.message, variant: "destructive" });
      return;
    }
    const ownerById = new Map((owners || []).map((owner) => [owner.user_id, owner]));

    const combined = (profiles || []).map((p) => {
      const bal: any = balMap.get(p.user_id);
      const invite: any = inviteByUser.get(p.user_id);
      const owner: any = invite?.created_by ? ownerById.get(invite.created_by) : null;
      return {
        ...p,
        balance: bal?.balance ?? 0,
        frozen: bal?.frozen ?? 0,
        on_hold: bal?.on_hold ?? 0,
        admin_name: owner?.full_name || invite?.admin_name || owner?.email || null,
        invite_code: invite?.code || null,
      };
    });
    setAllUsers(combined);
  }, [usersPage, toast]);

  const fetchOverviewStats = useCallback(async () => {
    const { data } = await supabase.rpc("admin_overview_stats" as any);
    const row = Array.isArray(data) ? data[0] : data;
    if (row) {
      setStats({
        totalUsers: Number(row.total_users) || 0,
        totalTrades: Number(row.total_trades) || 0,
        totalBalance: Number(row.total_balance) || 0,
        pendingWithdrawals: Number(row.pending_withdrawals) || 0,
      });
    }
  }, []);

  const fetchAllTrades = useCallback(async () => {
    const { data } = await supabase
      .from("trades")
      .select("id, user_id, trading_pair, direction, stake_amount, leverage, entry_price, status, decision, profit_rate, created_at, ends_at, execute_at, modified_by_admin, status_indicator, email")
      .order("created_at", { ascending: false })
      .limit(50);
    setAllTrades(data || []);
  }, []);

  const fetchAdmins = useCallback(async () => {
    const { data } = await supabase
      .from("admin_profiles")
      .select("id, user_id, email, full_name, role, is_active, primary_invite_code, created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    setAdmins(data || []);
  }, []);

  const fetchTradeRules = useCallback(async () => {
    const { data } = await supabase
      .from("trade_rules")
      .select("id, min_stake, max_stake, profit_rate, created_at")
      .order("min_stake", { ascending: true });
    setTradeRules(data || []);
  }, []);

  const fetchInviteCodes = useCallback(async () => {
    const { data } = await supabase
      .from("invite_codes")
      .select("id, code, is_active, current_uses, max_uses, used_by, created_at, expires_at, created_by, admin_name")
      .order("created_at", { ascending: false })
      .limit(50);
    setInviteCodes(data || []);
  }, []);

  const fetchRechargeCodes = useCallback(async () => {
    const { data } = await supabase
      .from("recharge_codes")
      .select("id, code, amount, status, user_id, created_at, redeemed_at, created_by")
      .order("created_at", { ascending: false })
      .limit(50);
    setRechargeCodes(data || []);
  }, []);

  const fetchWithdrawals = useCallback(async () => {
    const { data } = await supabase
      .from("withdraw_requests")
      .select("id, user_id, amount, status, withdraw_code, admin_notes, email, created_at, processed_at")
      .order("created_at", { ascending: false })
      .limit(50);
    setWithdrawals(data || []);
  }, []);

  useEffect(() => {
    // Overview stats via a single RPC (no full-table downloads)
    fetchOverviewStats();
  }, [fetchOverviewStats]);

  useEffect(() => {
    // Tab-gated fetching — only load what the active tab needs
    if (activeTab === "overview") {
      fetchOverviewStats();
    } else if (activeTab === "users") {
      fetchAllUsers();
    } else if (activeTab === "trades") {
      fetchAllTrades();
    } else if (activeTab === "withdrawals") {
      fetchWithdrawals();
    } else if (activeTab === "admins") {
      fetchAdmins();
    } else if (activeTab === "rules") {
      fetchTradeRules();
    } else if (activeTab === "invite") {
      fetchInviteCodes();
    } else if (activeTab === "recharge") {
      fetchRechargeCodes();
    }
  }, [activeTab, fetchOverviewStats, fetchAllUsers, fetchAllTrades, fetchWithdrawals, fetchAdmins, fetchTradeRules, fetchInviteCodes, fetchRechargeCodes]);

  const handleUpdateBalance = async () => {
    if (!editingUser) return;
    const prev = allUsers;
    setAllUsers((list) => list.map((u) => u.user_id === editingUser.user_id
      ? { ...u, balance: balanceForm.balance, frozen: balanceForm.frozen, on_hold: balanceForm.on_hold }
      : u));
    setEditingUser(null);
    try {
      const { error } = await supabase.rpc("admin_update_user_balance", {
        p_user_id: editingUser.user_id,
        p_balance: balanceForm.balance,
        p_frozen: balanceForm.frozen,
        p_on_hold: balanceForm.on_hold,
        p_description: balanceForm.description || "Super Admin balance update",
      });
      if (error) throw error;
      toast({ title: "Balance updated" });
    } catch (err: any) {
      setAllUsers(prev);
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleSetWin = async (tradeId: string) => {
    const prev = allTrades;
    setAllTrades((list) => list.map((t) => t.id === tradeId ? { ...t, decision: "win", modified_by_admin: true } : t));
    try {
      const { error } = await supabase.from("trades").update({ decision: "win", modified_by_admin: true }).eq("id", tradeId);
      if (error) throw error;
      toast({ title: "Trade set to WIN" });
    } catch (err: any) {
      setAllTrades(prev);
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleToggleAdmin = async (adminId: string, isActive: boolean) => {
    const prev = admins;
    setAdmins((list) => list.map((a) => a.id === adminId ? { ...a, is_active: !isActive } : a));
    try {
      const { error } = await supabase.from("admin_profiles").update({ is_active: !isActive }).eq("id", adminId);
      if (error) throw error;
      toast({ title: `Admin ${isActive ? "deactivated" : "activated"}` });
    } catch (err: any) {
      setAdmins(prev);
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handlePromoteUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = promoteAdminEmail.trim();
    if (!email) return;

    setPromotingAdmin(true);
    try {
      const { data, error } = await supabase.rpc("super_admin_promote_user", {
        p_email: email,
        p_role: promoteAdminRole,
      });
      if (error) throw error;

      const result = data as {
        success?: boolean;
        email?: string;
        role?: string;
        already_admin?: boolean;
        invite_code?: string;
      };
      if (!result?.success) throw new Error("Admin access could not be updated.");

      toast({
        title: result.already_admin ? "Admin access updated" : "Admin account created",
        description: `${result.email || email} is now an active ${result.role?.replace("_", " ") || promoteAdminRole}.`,
      });
      setPromoteAdminOpen(false);
      setPromoteAdminEmail("");
      setPromoteAdminRole("admin");
      await fetchAdmins();
    } catch (err: any) {
      toast({ title: "Could not add admin", description: err.message, variant: "destructive" });
    } finally {
      setPromotingAdmin(false);
    }
  };

  const handleUpdateTradeRule = async () => {
    if (!editingRule) return;
    setLoading(true);
    try {
      await supabase.from("trade_rules").update({
        min_stake: ruleForm.min_stake,
        max_stake: ruleForm.max_stake,
        profit_rate: ruleForm.profit_rate,
      }).eq("id", editingRule.id);
      toast({ title: "Trade rule updated" });
      setEditingRule(null);
      fetchTradeRules();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  const handleGenerateInviteCode = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("admin_create_invite_code");
      if (error) throw error;
      toast({ title: "Invite code generated", description: data });
      fetchInviteCodes();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  const handleGenerateRechargeCode = async () => {
    if (!rechargeAmount || isNaN(Number(rechargeAmount))) {
      toast({ title: "Enter a valid amount", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const { data: code, error } = await supabase.rpc("admin_create_recharge_code", { p_amount: Number(rechargeAmount) });
      if (error) throw error;
      toast({ title: "Recharge code generated", description: `${code} - $${rechargeAmount}` });
      setRechargeAmount("");
      fetchRechargeCodes();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  const handleSendMessage = async () => {
    if (!messageUser || !messageText.trim()) return;
    setLoading(true);
    try {
      await supabase.from("messages").insert({ user_id: messageUser.user_id, message: messageText, is_read: false });
      toast({ title: "Message sent" });
      setMessageUser(null);
      setMessageText("");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  const handleWithdrawalAction = async (id: string, status: string) => {
    setLoading(true);
    try {
      await supabase.from("withdraw_requests").update({ status, processed_at: new Date().toISOString() }).eq("id", id);
      toast({ title: `Withdrawal ${status}` });
      fetchWithdrawals();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const handleSendPasswordReset = async (email: string | null | undefined) => {
    if (!email) {
      toast({ title: "No email on file", variant: "destructive" });
      return;
    }
    setResetting(email);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast({ title: "Reset email sent", description: email });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setResetting(null);
    }
  };

  const handleSetPassword = async () => {
    if (!passwordTarget || newPassword.length < 8) {
      toast({ title: "Password must be at least 8 characters", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-set-password", {
        body: { user_id: passwordTarget.user_id, password: newPassword },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast({ title: "Password updated", description: `New password for ${passwordTarget.email} set.` });
      setPasswordTarget(null);
      setNewPassword("");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };


  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-6 w-6 text-primary" />
            <div>
              <h1 className="text-xl font-bold text-foreground">Super Admin Dashboard</h1>
              <p className="text-sm text-muted-foreground">{adminProfile?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate("/")}>
              <Home className="h-4 w-4 mr-2" /> Back to Home
            </Button>
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" /> Sign Out
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <Card><CardContent className="p-4 flex items-center gap-3">
            <Users className="h-8 w-8 text-primary" />
            <div><p className="text-2xl font-bold">{stats.totalUsers}</p><p className="text-xs text-muted-foreground">Total Users</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <TrendingUp className="h-8 w-8 text-chart-1" />
            <div><p className="text-2xl font-bold">{stats.totalTrades}</p><p className="text-xs text-muted-foreground">Active Trades</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <DollarSign className="h-8 w-8 text-chart-2" />
            <div><p className="text-2xl font-bold">${stats.totalBalance.toFixed(0)}</p><p className="text-xs text-muted-foreground">Total Balance</p></div>
          </CardContent></Card>
          <Card><CardContent className="p-4 flex items-center gap-3">
            <ArrowDownToLine className="h-8 w-8 text-chart-3" />
            <div><p className="text-2xl font-bold">{stats.pendingWithdrawals}</p><p className="text-xs text-muted-foreground">Pending Withdrawals</p></div>
          </CardContent></Card>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-4 md:grid-cols-10 w-full">
            <TabsTrigger value="overview"><BarChart3 className="h-4 w-4 mr-1 hidden md:block" />Overview</TabsTrigger>
            <TabsTrigger value="users"><Users className="h-4 w-4 mr-1 hidden md:block" />Users</TabsTrigger>
            <TabsTrigger value="trades"><TrendingUp className="h-4 w-4 mr-1 hidden md:block" />Trades</TabsTrigger>
            <TabsTrigger value="admins"><Shield className="h-4 w-4 mr-1 hidden md:block" />Admins</TabsTrigger>
            <TabsTrigger value="rules"><Settings className="h-4 w-4 mr-1 hidden md:block" />Rules</TabsTrigger>
            <TabsTrigger value="invite"><Ticket className="h-4 w-4 mr-1 hidden md:block" />Invite</TabsTrigger>
            <TabsTrigger value="recharge"><CreditCard className="h-4 w-4 mr-1 hidden md:block" />Recharge</TabsTrigger>
            <TabsTrigger value="withdrawals"><ArrowDownToLine className="h-4 w-4 mr-1 hidden md:block" />Withdrawals</TabsTrigger>
            <TabsTrigger value="deposit-wallets">Wallets</TabsTrigger>
            <TabsTrigger value="deposits">Deposits</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview">
            <div className="grid md:grid-cols-2 gap-6">
              <Card>
                <CardHeader><CardTitle>Recent Users</CardTitle></CardHeader>
                <CardContent>
                  {allUsers.slice(0, 5).map((u) => (
                    <div key={u.user_id} className="flex justify-between items-center py-2 border-b last:border-0">
                      <div>
                        <p className="font-medium text-sm">{u.full_name || u.email}</p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </div>
                      <span className="font-mono text-sm">${(u.balance || 0).toFixed(2)}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Recent Trades</CardTitle></CardHeader>
                <CardContent>
                  {allTrades.slice(0, 5).map((t) => (
                    <div key={t.id} className="flex justify-between items-center py-2 border-b last:border-0">
                      <div>
                        <p className="font-mono text-sm">{t.trading_pair}</p>
                        <p className="text-xs text-muted-foreground">{t.email || t.user_id.slice(0, 8)}</p>
                      </div>
                      <div className="text-right">
                        <Badge variant={t.direction === "long" ? "default" : "destructive"} className="text-xs">{t.direction}</Badge>
                        <p className="text-xs mt-1">${t.stake_amount}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Users Tab */}
          <TabsContent value="users">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>All Users ({usersTotal})</CardTitle>
                <Button variant="outline" size="sm" onClick={fetchAllUsers}><RefreshCw className="h-4 w-4" /></Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Admin</TableHead>
                        <TableHead>Invite Code</TableHead>
                        <TableHead>Balance</TableHead>
                        <TableHead>Frozen</TableHead>
                        <TableHead>Password</TableHead>
                        <TableHead>Joined</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allUsers.map((u) => (
                        <TableRow key={u.user_id}>
                          <TableCell className="font-mono text-xs">{u.email || "N/A"}</TableCell>
                          <TableCell>{u.full_name || "—"}</TableCell>
                          <TableCell>{u.admin_name || "—"}</TableCell>
                          <TableCell className="font-mono text-xs">{u.invite_code || "—"}</TableCell>
                          <TableCell>${(u.balance ?? 0).toFixed(2)}</TableCell>
                          <TableCell>${(u.frozen ?? 0).toFixed(2)}</TableCell>
                          <TableCell className="space-x-1 whitespace-nowrap">
                            <Button size="sm" variant="outline" onClick={() => handleSendPasswordReset(u.email)} disabled={resetting === u.email}>
                              {resetting === u.email ? "Sending…" : "Reset"}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => { setPasswordTarget({ user_id: u.user_id, email: u.email || u.user_id, label: u.full_name || u.email || u.user_id }); setNewPassword(""); }}>
                              Set
                            </Button>
                          </TableCell>
                          <TableCell className="text-xs">{new Date(u.created_at).toLocaleDateString()}</TableCell>
                          <TableCell className="space-x-1">
                            <Button size="sm" variant="outline" onClick={() => {
                              setEditingUser(u);
                              setBalanceForm({ balance: u.balance ?? 0, frozen: u.frozen ?? 0, on_hold: u.on_hold ?? 0, description: "" });
                            }}><DollarSign className="h-3 w-3" /></Button>
                            <Button size="sm" variant="outline" onClick={() => setMessageUser(u)}>
                              <Send className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {allUsers.length === 0 && (
                        <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">No users</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex items-center justify-between pt-4">
                  <p className="text-xs text-muted-foreground">
                    Page {usersPage + 1} of {Math.max(1, Math.ceil(usersTotal / USERS_PAGE_SIZE))}
                  </p>
                  <div className="space-x-2">
                    <Button size="sm" variant="outline" disabled={usersPage === 0} onClick={() => setUsersPage((p) => Math.max(0, p - 1))}>Prev</Button>
                    <Button size="sm" variant="outline" disabled={(usersPage + 1) * USERS_PAGE_SIZE >= usersTotal} onClick={() => setUsersPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>


          {/* Trades Tab */}
          <TabsContent value="trades">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Active Trades ({allTrades.length})</CardTitle>
                <Button variant="outline" size="sm" onClick={fetchAllTrades}><RefreshCw className="h-4 w-4" /></Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>User</TableHead>
                        <TableHead>Pair</TableHead>
                        <TableHead>Direction</TableHead>
                        <TableHead>Stake</TableHead>
                        <TableHead>Leverage</TableHead>
                        <TableHead>Decision</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allTrades.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell className="text-xs">{t.email || t.user_id.slice(0, 8)}</TableCell>
                          <TableCell className="font-mono">{t.trading_pair}</TableCell>
                          <TableCell><Badge variant={t.direction === "long" ? "default" : "destructive"}>{t.direction}</Badge></TableCell>
                          <TableCell>${t.stake_amount}</TableCell>
                          <TableCell>{t.leverage}x</TableCell>
                          <TableCell><Badge variant={t.decision === "win" ? "default" : "secondary"}>{t.decision || "none"}</Badge></TableCell>
                          <TableCell>
                            {!t.decision && (
                              <Button size="sm" onClick={() => handleSetWin(t.id)} disabled={loading}>
                                <Check className="h-3 w-3 mr-1" /> Win
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                      {allTrades.length === 0 && (
                        <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No active trades</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Admins Tab */}
          <TabsContent value="admins">
            <div className="space-y-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Admin Profiles</CardTitle>
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={() => setPromoteAdminOpen(true)}>
                      <UserPlus className="h-4 w-4 mr-1" /> Add Admin
                    </Button>
                    <Button variant="outline" size="sm" onClick={fetchAdmins} aria-label="Refresh admin profiles"><RefreshCw className="h-4 w-4" /></Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Email</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Invite Code</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Password</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {admins.map((a) => (
                          <TableRow key={a.id}>
                            <TableCell className="text-xs">{a.email}</TableCell>
                            <TableCell>{a.full_name || "—"}</TableCell>
                            <TableCell><Badge>{a.role}</Badge></TableCell>
                            <TableCell className="font-mono text-xs">{a.primary_invite_code || "—"}</TableCell>
                            <TableCell>
                              <Badge variant={a.is_active ? "default" : "secondary"}>
                                {a.is_active ? "Active" : "Inactive"}
                              </Badge>
                            </TableCell>
                            <TableCell className="space-x-1 whitespace-nowrap">
                              <Button size="sm" variant="outline" onClick={() => handleSendPasswordReset(a.email)} disabled={resetting === a.email}>
                                {resetting === a.email ? "Sending…" : "Reset"}
                              </Button>
                              <Button size="sm" variant="secondary" onClick={() => { setPasswordTarget({ user_id: a.user_id, email: a.email, label: a.full_name || a.email }); setNewPassword(""); }}>
                                Set
                              </Button>
                            </TableCell>
                            <TableCell>
                              <Button size="sm" variant={a.is_active ? "destructive" : "default"} onClick={() => handleToggleAdmin(a.id, a.is_active)} disabled={loading || a.user_id === user?.id}>
                                {a.is_active ? "Deactivate" : "Activate"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

            </div>
          </TabsContent>

          {/* Trade Rules Tab */}
          <TabsContent value="rules">
            <Card>
              <CardHeader><CardTitle>Trade Rules</CardTitle></CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Min Stake</TableHead>
                        <TableHead>Max Stake</TableHead>
                        <TableHead>Profit Rate</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tradeRules.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell>${r.min_stake}</TableCell>
                          <TableCell>${r.max_stake}</TableCell>
                          <TableCell>{(r.profit_rate * 100).toFixed(1)}%</TableCell>
                          <TableCell>
                            <Button size="sm" variant="outline" onClick={() => {
                              setEditingRule(r);
                              setRuleForm({ min_stake: r.min_stake, max_stake: r.max_stake, profit_rate: r.profit_rate });
                            }}>Edit</Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {tradeRules.length === 0 && (
                        <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No trade rules</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Invite Codes Tab */}
          <TabsContent value="invite">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>All Invite Codes</CardTitle>
                  <CardDescription>Each new code allows one sign-up and expires in 24 hours.</CardDescription>
                </div>
                <Button size="sm" onClick={handleGenerateInviteCode} disabled={loading}>
                  <Plus className="h-4 w-4 mr-1" /> Generate
                </Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Admin</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Uses</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead>Expires</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inviteCodes.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-mono font-bold">{c.code}</TableCell>
                          <TableCell className="text-xs">{c.admin_name || "—"}</TableCell>
                          <TableCell>
                            {(() => {
                              const status = getInviteCodeStatus(c);
                              return <Badge variant={getInviteCodeBadgeVariant(status)}>{status}</Badge>;
                            })()}
                          </TableCell>
                          <TableCell>{c.current_uses || 0}/{c.max_uses || "∞"}</TableCell>
                          <TableCell className="text-xs">{new Date(c.created_at).toLocaleDateString()}</TableCell>
                          <TableCell className="text-xs">{c.expires_at ? new Date(c.expires_at).toLocaleString() : "No expiry"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Recharge Codes Tab */}
          <TabsContent value="recharge">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>All Recharge Codes</CardTitle>
                <div className="flex items-center gap-2">
                  <Input type="number" placeholder="Amount" value={rechargeAmount} onChange={(e) => setRechargeAmount(e.target.value)} className="w-28" />
                  <Button size="sm" onClick={handleGenerateRechargeCode} disabled={loading}><Plus className="h-4 w-4 mr-1" /> Generate</Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rechargeCodes.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-mono font-bold">{c.code}</TableCell>
                          <TableCell>${c.amount}</TableCell>
                          <TableCell><Badge variant={c.status === "active" ? "default" : "secondary"}>{c.status}</Badge></TableCell>
                          <TableCell className="text-xs">{new Date(c.created_at).toLocaleDateString()}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Withdrawals Tab */}
          <TabsContent value="withdrawals">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>All Withdrawal Requests</CardTitle>
                <Button variant="outline" size="sm" onClick={fetchWithdrawals}><RefreshCw className="h-4 w-4" /></Button>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>User</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {withdrawals.map((w) => (
                        <TableRow key={w.id}>
                          <TableCell className="text-xs">{w.email || w.user_id.slice(0, 8)}</TableCell>
                          <TableCell className="font-bold">${w.amount}</TableCell>
                          <TableCell>
                            <Badge variant={w.status === "pending" ? "secondary" : w.status === "approved" ? "default" : "destructive"}>{w.status}</Badge>
                          </TableCell>
                          <TableCell className="text-xs">{new Date(w.created_at).toLocaleDateString()}</TableCell>
                          <TableCell className="space-x-1">
                            {w.status === "pending" && (
                              <>
                                <Button size="sm" variant="default" onClick={() => handleWithdrawalAction(w.id, "approved")} disabled={loading}><Check className="h-3 w-3" /></Button>
                                <Button size="sm" variant="destructive" onClick={() => handleWithdrawalAction(w.id, "rejected")} disabled={loading}><X className="h-3 w-3" /></Button>
                              </>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                      {withdrawals.length === 0 && (
                        <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No withdrawal requests</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="deposit-wallets">
            <WalletManagerTab />
          </TabsContent>

          <TabsContent value="deposits">
            <DepositRequestsTab />
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Balance Dialog */}
      <Dialog open={!!editingUser} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Balance - {editingUser?.email}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Balance ($)</Label><Input type="number" value={balanceForm.balance} onChange={(e) => setBalanceForm({ ...balanceForm, balance: Number(e.target.value) })} /></div>
            <div><Label>Frozen ($)</Label><Input type="number" value={balanceForm.frozen} onChange={(e) => setBalanceForm({ ...balanceForm, frozen: Number(e.target.value) })} /></div>
            <div><Label>On Hold ($)</Label><Input type="number" value={balanceForm.on_hold} onChange={(e) => setBalanceForm({ ...balanceForm, on_hold: Number(e.target.value) })} /></div>
            <div><Label>Description</Label><Input value={balanceForm.description} onChange={(e) => setBalanceForm({ ...balanceForm, description: e.target.value })} placeholder="Reason" /></div>
            <Button onClick={handleUpdateBalance} disabled={loading} className="w-full">Update Balance</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Send Message Dialog */}
      <Dialog open={!!messageUser} onOpenChange={(open) => !open && setMessageUser(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Message - {messageUser?.email}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Textarea placeholder="Type your message..." value={messageText} onChange={(e) => setMessageText(e.target.value)} rows={4} />
            <Button onClick={handleSendMessage} disabled={loading || !messageText.trim()} className="w-full"><Send className="h-4 w-4 mr-2" /> Send</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Trade Rule Dialog */}
      <Dialog open={!!editingRule} onOpenChange={(open) => !open && setEditingRule(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Trade Rule</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Min Stake ($)</Label><Input type="number" value={ruleForm.min_stake} onChange={(e) => setRuleForm({ ...ruleForm, min_stake: Number(e.target.value) })} /></div>
            <div><Label>Max Stake ($)</Label><Input type="number" value={ruleForm.max_stake} onChange={(e) => setRuleForm({ ...ruleForm, max_stake: Number(e.target.value) })} /></div>
            <div><Label>Profit Rate (decimal)</Label><Input type="number" step="0.01" value={ruleForm.profit_rate} onChange={(e) => setRuleForm({ ...ruleForm, profit_rate: Number(e.target.value) })} /></div>
            <Button onClick={handleUpdateTradeRule} disabled={loading} className="w-full">Update Rule</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Set Password Dialog */}
      <Dialog open={!!passwordTarget} onOpenChange={(open) => { if (!open) { setPasswordTarget(null); setNewPassword(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Set new password — {passwordTarget?.label}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Existing passwords are stored as one-way bcrypt hashes and cannot be revealed. Set a new one here and share it securely with the user.
            </p>
            <div>
              <Label>New password (8–72 chars)</Label>
              <Input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Enter new password" />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" type="button" onClick={() => setNewPassword(Math.random().toString(36).slice(-10) + "A1!")}>Generate</Button>
              <Button onClick={handleSetPassword} disabled={loading || newPassword.length < 8} className="flex-1">Update password</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add or promote an existing account to an admin role */}
      <Dialog open={promoteAdminOpen} onOpenChange={(open) => {
        setPromoteAdminOpen(open);
        if (!open) {
          setPromoteAdminEmail("");
          setPromoteAdminRole("admin");
        }
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add or promote an admin</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePromoteUser} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Enter the email of an existing account. They must register and verify their account before you can grant admin access.
            </p>
            <div className="space-y-2">
              <Label htmlFor="promote-admin-email">Account email</Label>
              <Input
                id="promote-admin-email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={promoteAdminEmail}
                onChange={(event) => setPromoteAdminEmail(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="promote-admin-role">Admin role</Label>
              <Select value={promoteAdminRole} onValueChange={(value) => setPromoteAdminRole(value as "admin" | "super_admin")}>
                <SelectTrigger id="promote-admin-role" aria-label="Admin role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="super_admin">Super Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" className="w-full" disabled={promotingAdmin || !promoteAdminEmail.trim()}>
              {promotingAdmin ? "Saving…" : "Grant Admin Access"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminDashboard;
