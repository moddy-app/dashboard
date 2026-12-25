import { Spinner } from '@/components/ui/spinner'
import { useState, useEffect, useCallback } from "react"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import { useSearchParams } from "react-router-dom"
import { ShieldIcon, UsersIcon, ServerIcon, AlertTriangleIcon, SearchIcon, BotIcon, TrendingUpIcon, RefreshCwIcon, XCircleIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '@/components/icons'
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Field, FieldTitle, FieldDescription } from "@/components/ui/field"
import { useGuildContext } from "@/contexts/GuildContext"
import { getGlobalStats, getBotStatus, getAllGuilds, searchUsers, getTallyForms, getTallySubmissions, getTallySubmission, updateTallySubmission, registerTallyForm } from "@/services/staff"
import { getStatsOverview } from "@/services/stats"
import type { GlobalStats, BotStatus, StaffGuildRow, UserFullProfile, TallyForm, TallySubmissionsResponse, TallySubmissionDetail, TallySubmissionStatus } from "@/types/api"
import { CasesBrowser } from "@/components/cases/cases-browser"
import { AutomodBudgetPanel } from "@/components/automod/automod-budget-panel"
import { StatsPanel } from "@/components/stats/stats-panel"
import { TeamPanel } from "@/components/staff/team-panel"
import { canModerateCases } from "@/lib/cases"
import { CAN_ACCESS_BOT, hasRole, resolveStaffTab } from "@/lib/staff-access"

const STAT_TONE = {
  info: { box: 'bg-info/10', icon: 'text-info' },
  warning: { box: 'bg-warning/10', icon: 'text-warning' },
  primary: { box: 'bg-primary/10', icon: 'text-primary' },
  destructive: { box: 'bg-destructive/10', icon: 'text-destructive' },
} as const

// ─── Stats globales ───────────────────────────────────────────────────────────

/** « 2 j 3 h 4 min » / « 3 h 4 min » : la durée de fonctionnement du bot. */
function formatUptime(seconds: number, t: TFunction): string {
  const total = Math.max(0, Math.floor(seconds))
  const d = Math.floor(total / 86400)
  const h = Math.floor((total % 86400) / 3600)
  const m = Math.floor((total % 3600) / 60)
  return d > 0 ? t('staff.bot.uptimeDays', { d, h, m }) : t('staff.bot.uptimeHours', { h, m })
}

function StatsTab({ staffRoles }: { staffRoles: string[] }) {
  const { t } = useTranslation()
  const [stats, setStats] = useState<GlobalStats | null>(null)
  const [botStatus, setBotStatus] = useState<BotStatus | null>(null)
  const [botUnreachable, setBotUnreachable] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const canSeeBot = hasRole(staffRoles, CAN_ACCESS_BOT)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // Le statut du bot est une lecture à part (le backend la relaie au bot, qui peut
      // être éteint ou redémarrer) : son échec ne doit pas masquer les chiffres de la base.
      // `total_guilds` peut compter les lignes de la table `guilds`, serveurs
      // quittés compris : le nombre actuel est la jauge mesurée par le bot.
      const [s, b, overview] = await Promise.all([
        getGlobalStats(),
        canSeeBot
          ? getBotStatus().catch((e) => {
              console.error('[Staff] Failed to load bot status:', e)
              return undefined
            })
          : Promise.resolve(null),
        getStatsOverview().catch((e) => {
          console.error('[Staff] Failed to load bot gauges:', e)
          return null
        }),
      ])
      const guildsNow = overview?.gauges.find((g) => g.metric === 'bot.guilds')?.value
      setStats(guildsNow == null ? s : { ...s, total_guilds: guildsNow })
      setBotStatus(b ?? null)
      setBotUnreachable(b === undefined)
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : '')
      console.error('[Staff] Failed to load stats:', e)
    } finally {
      setLoading(false)
    }
  }, [canSeeBot])

  useEffect(() => { load() }, [load])

  if (loading) return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
    </div>
  )

  if (error !== null) return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <XCircleIcon className="size-8 text-destructive" />
      <p className="text-sm text-muted-foreground">{error || t('staff.stats.loadError')}</p>
      <Button variant="outline" size="sm" onClick={load}>
        <RefreshCwIcon data-icon="inline-start" />
        {t('guildOverview.refresh')}
      </Button>
    </div>
  )

  const statCards = stats ? [
    { label: t('staff.stats.totalUsers'), value: stats.total_users.toLocaleString(), icon: UsersIcon, tone: 'info' as const },
    { label: t('staff.stats.premiumUsers'), value: stats.premium_users.toLocaleString(), icon: TrendingUpIcon, tone: 'warning' as const },
    { label: t('staff.stats.totalGuilds'), value: stats.total_guilds.toLocaleString(), icon: ServerIcon, tone: 'primary' as const },
    { label: t('staff.stats.openCases'), value: stats.open_cases.toLocaleString(), icon: AlertTriangleIcon, tone: 'destructive' as const },
  ] : []

  return (
    <div className="flex flex-col gap-6">
      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map(({ label, value, icon: Icon, tone }) => (
            <Card key={label} className="py-0">
              <CardContent className="flex items-center gap-4 p-6">
                <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', STAT_TONE[tone].box)}>
                  <Icon className={cn('size-5', STAT_TONE[tone].icon)} />
                </div>
                <div className="min-w-0">
                  <p className="text-2xl font-bold leading-none">{value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {canSeeBot && (botStatus || botUnreachable) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <BotIcon className="size-4" />
              {t('staff.bot.title')}
              {botStatus && (
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs',
                    botStatus.status === 'online' ? 'text-success border-success/30' : 'text-destructive border-destructive/30',
                  )}
                >
                  {t(`staff.bot.state.${botStatus.status === 'online' ? 'online' : 'offline'}`)}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          {botStatus ? (
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: t('staff.bot.shards'), value: botStatus.shards.length.toLocaleString() },
                { label: t('staff.bot.latency'), value: `${Math.round(botStatus.latency_ms)} ms` },
                { label: t('staff.bot.uptime'), value: formatUptime(botStatus.uptime_seconds, t) },
                { label: t('staff.bot.memory'), value: `${Math.round(botStatus.memory_mb)} MB` },
                { label: t('staff.bot.guilds'), value: botStatus.guilds.toLocaleString() },
                { label: t('staff.bot.users'), value: botStatus.users.toLocaleString() },
              ].map(({ label, value }) => (
                <div key={label} className="flex flex-col gap-1">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="font-semibold tabular-nums">{value}</p>
                </div>
              ))}
            </CardContent>
          ) : (
            <CardContent>
              <p className="text-sm text-muted-foreground">{t('staff.bot.unreachable')}</p>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  )
}

// ─── Utilisateurs ─────────────────────────────────────────────────────────────

function UsersTab() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [users, setUsers] = useState<UserFullProfile[]>([])
  const [loading, setLoading] = useState(false)
  // La recherche effectivement lancée : le message « aucun résultat » ne doit pas
  // changer à chaque frappe dans le champ.
  const [searchedQuery, setSearchedQuery] = useState<string | null>(null)

  const search = async () => {
    const wanted = query.trim()
    if (!wanted) return
    setLoading(true)
    try {
      const result = await searchUsers(wanted)
      setUsers(result)
      setSearchedQuery(wanted)
    } catch (e) {
      console.error('[Staff] searchUsers error:', e)
      toast.error(t('staff.users.searchError'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('staff.users.searchPlaceholder')}
          onKeyDown={(e) => e.key === 'Enter' && search()}
          className="flex-1"
        />
        <Button onClick={search} disabled={loading} size="icon" variant="secondary">
          {loading ? <Spinner /> : <SearchIcon className="size-4" />}
        </Button>
      </div>

      {searchedQuery !== null && users.length === 0 && !loading && (
        <p className="text-sm text-muted-foreground text-center py-6">{t('staff.users.empty', { query: searchedQuery })}</p>
      )}

      {users.length > 0 && (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('staff.users.id')}</TableHead>
                <TableHead>{t('staff.users.email')}</TableHead>
                <TableHead>{t('staff.users.roles')}</TableHead>
                <TableHead>{t('staff.users.cases')}</TableHead>
                <TableHead>{t('staff.users.created')}</TableHead>
                <TableHead>{t('staff.users.attributes')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.user_id}>
                  <TableCell className="font-mono text-xs">{u.user_id}</TableCell>
                  <TableCell className="text-sm">{u.email ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell>
                    {(u.staff_roles ?? []).length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {(u.staff_roles ?? []).map((r) => (
                          <Badge key={r} variant="secondary" className="text-xs">{r}</Badge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="text-sm tabular-nums">{u.open_cases}/{u.total_cases}</span>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">
                    {new Date(u.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(u.attributes ?? {}).map(([k, v]) =>
                        v ? (
                          <Badge
                            key={k}
                            variant={k === 'BLACKLISTED' ? 'destructive' : k === 'PREMIUM' ? 'default' : 'secondary'}
                            className="text-xs"
                          >
                            {k}
                          </Badge>
                        ) : null
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}

// ─── Serveurs ─────────────────────────────────────────────────────────────────

function GuildsTab() {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [guilds, setGuilds] = useState<StaffGuildRow[]>([])
  const [loading, setLoading] = useState(false)

  const fetchGuilds = useCallback(async (q?: string) => {
    setLoading(true)
    try {
      setGuilds(await getAllGuilds({ search: q?.trim() || undefined, limit: 50 }))
    } catch (e) {
      console.error('[Staff] getAllGuilds error:', e)
      toast.error(t('staff.guilds.loadError'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => { fetchGuilds() }, [fetchGuilds])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('staff.guilds.searchPlaceholder')}
          onKeyDown={(e) => e.key === 'Enter' && fetchGuilds(search)}
          className="flex-1"
        />
        <Button onClick={() => fetchGuilds(search)} variant="secondary" disabled={loading} size="icon">
          {loading ? <Spinner /> : <RefreshCwIcon className="size-4" />}
        </Button>
      </div>

      {guilds.length > 0 ? (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('staff.guilds.id')}</TableHead>
                <TableHead>{t('staff.guilds.modules')}</TableHead>
                <TableHead>{t('staff.guilds.createdAt')}</TableHead>
                <TableHead>{t('staff.guilds.attributes')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {guilds.map((g) => (
                <TableRow key={g.guild_id}>
                  <TableCell className="font-mono text-xs">{g.guild_id}</TableCell>
                  <TableCell className="tabular-nums">{g.modules_count}</TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">
                    {g.created_at ? new Date(g.created_at).toLocaleDateString() : <span>—</span>}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(g.attributes ?? {}).map(([k, v]) => {
                        if (!v) return null
                        if (k === 'BLACKLISTED') return (
                          <Badge key={k} variant="destructive" className="text-xs">{k}</Badge>
                        )
                        if (k === 'PREMIUM') return (
                          <Badge key={k} className="text-xs bg-warning/10 text-warning border-warning/30">Max</Badge>
                        )
                        if (k === 'OFFICIAL_SERVER') return (
                          <Badge key={k} variant="outline" className="text-xs text-info border-info/30">Official</Badge>
                        )
                        return <Badge key={k} variant="secondary" className="text-xs">{k}</Badge>
                      })}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : !loading ? (
        <p className="text-sm text-muted-foreground text-center py-6">{t('staff.guilds.empty')}</p>
      ) : null}
    </div>
  )
}

// ─── Cases ────────────────────────────────────────────────────────────────────

function CasesTab() {
  const { t } = useTranslation()
  const { user } = useGuildContext()
  const canModerate = canModerateCases(user)

  // Panel staff (équipe Moddy) : uniquement les cases global + network.
  // Le type est affiché car les deux coexistent ici (contrairement à une vue serveur).
  return (
    <CasesBrowser
      title={t("cases.staff.title")}
      baseFilters={{ type: ["global", "network"] }}
      canModerate={canModerate}
      canCreate={canModerate}
      showType
      emptyTitle={t("cases.staff.emptyTitle")}
      emptyDescription={t("cases.staff.emptyDescription")}
      lockCaseType="global"
      createDefaults={{ case_type: "global", scope_type: "platform" }}
    />
  )
}

// ─── Formulaires / Candidatures ───────────────────────────────────────────────

const HIDDEN_FIELD_LABELS = ['session', 'discord_id', 'email']

type FormsView =
  | { type: 'list' }
  | { type: 'submissions'; formId: string; formTitle: string }
  | { type: 'detail'; submissionId: string; formId: string; formTitle: string }

function StatusBadge({ status }: { status: TallySubmissionStatus }) {
  const { t } = useTranslation()
  if (status === 'done') return (
    <Badge className="text-xs bg-success/10 text-success border-success/30">
      {t('staff.forms.statusLabel.done')}
    </Badge>
  )
  if (status === 'rejected') return (
    <Badge variant="destructive" className="text-xs">
      {t('staff.forms.statusLabel.rejected')}
    </Badge>
  )
  return (
    <Badge className="text-xs bg-info/10 text-info border-info/30">
      {t('staff.forms.statusLabel.pending')}
    </Badge>
  )
}

function FormsList({ onSelect }: { onSelect: (form: TallyForm) => void }) {
  const { t } = useTranslation()
  const [forms, setForms] = useState<TallyForm[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [newFormId, setNewFormId] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newSecret, setNewSecret] = useState('')
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setForms(await getTallyForms())
    } catch (e) {
      setError(e instanceof Error ? e.message : '')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openDialog = () => {
    setNewFormId('')
    setNewTitle('')
    setNewSecret('')
    setDialogOpen(true)
  }

  const create = async () => {
    if (!newFormId.trim() || !newTitle.trim() || !newSecret.trim()) return
    setCreating(true)
    try {
      const created = await registerTallyForm(newFormId.trim(), {
        title: newTitle.trim(),
        signing_secret: newSecret.trim(),
      })
      setForms((prev) => [...prev, { ...created, submission_count: 0 }])
      setDialogOpen(false)
      toast.success(t('staff.forms.createSuccess'))
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : t('staff.forms.createError'))
    } finally {
      setCreating(false)
    }
  }

  if (loading) return <Skeleton className="h-48 rounded-xl" />

  if (error !== null) return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <XCircleIcon className="size-8 text-destructive" />
      <p className="text-sm text-muted-foreground">{error || t('staff.forms.loadError')}</p>
      <Button variant="outline" size="sm" onClick={load}>
        <RefreshCwIcon data-icon="inline-start" />
        {t('guildOverview.refresh')}
      </Button>
    </div>
  )

  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">{t('staff.tabs.forms')}</p>
        <Button size="sm" variant="outline" onClick={openDialog}>
          <PlusIcon data-icon="inline-start" />
          {t('staff.forms.createForm')}
        </Button>
      </div>

      {forms.length === 0 ? (
        <div className="flex flex-col items-center gap-5 py-16 text-center">
          <div className="rounded-full border bg-muted/40 p-5">
            <PlusIcon className="size-7 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium text-sm">{t('staff.forms.emptyTitle')}</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">{t('staff.forms.emptyDescription')}</p>
          </div>
          <Button size="sm" onClick={openDialog}>
            <PlusIcon data-icon="inline-start" />
            {t('staff.forms.createForm')}
          </Button>
        </div>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('staff.forms.formTitle')}</TableHead>
                <TableHead>{t('staff.forms.formId')}</TableHead>
                <TableHead>{t('staff.forms.createdAt')}</TableHead>
                <TableHead>{t('staff.forms.submissions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {forms.map((form) => (
                <TableRow key={form.form_id} className="cursor-pointer" onClick={() => onSelect(form)}>
                  <TableCell className="font-medium">{form.title}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{form.form_id}</TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">
                    {new Date(form.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="tabular-nums">{form.submission_count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('staff.forms.createDialog.title')}</DialogTitle>
            <DialogDescription>{t('staff.forms.createDialog.description')}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-1">
            <Field>
              <FieldTitle>{t('staff.forms.createDialog.formId')}</FieldTitle>
              <Input
                value={newFormId}
                onChange={(e) => setNewFormId(e.target.value)}
                placeholder="mYfOrM"
                className="font-mono mt-2"
              />
              <FieldDescription>{t('staff.forms.createDialog.formIdDescription')}</FieldDescription>
            </Field>
            <Field>
              <FieldTitle>{t('staff.forms.createDialog.formTitle')}</FieldTitle>
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Candidature modérateur"
                className="mt-2"
                onKeyDown={(e) => e.key === 'Enter' && create()}
              />
            </Field>
            <Field>
              <FieldTitle>{t('staff.forms.createDialog.signingSecret')}</FieldTitle>
              <Input
                value={newSecret}
                onChange={(e) => setNewSecret(e.target.value)}
                placeholder="tally_secret_..."
                type="password"
                className="font-mono mt-2"
              />
              <FieldDescription>{t('staff.forms.createDialog.signingSecretDescription')}</FieldDescription>
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={creating}>
              {t('staff.forms.createDialog.cancel')}
            </Button>
            <Button
              onClick={create}
              disabled={creating || !newFormId.trim() || !newTitle.trim() || !newSecret.trim()}
            >
              {creating && <Spinner data-icon="inline-start" />}
              {t('staff.forms.createDialog.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

const SUBMISSIONS_LIMIT = 50

function FormSubmissions({
  formId,
  formTitle,
  onSelect,
  onBack,
}: {
  formId: string
  formTitle: string
  onSelect: (submissionId: string) => void
  onBack: () => void
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState(0)
  const [data, setData] = useState<TallySubmissionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (p: number) => {
    setLoading(true)
    setError(null)
    try {
      setData(await getTallySubmissions(formId, SUBMISSIONS_LIMIT, p * SUBMISSIONS_LIMIT))
    } catch (e) {
      setError(e instanceof Error ? e.message : '')
    } finally {
      setLoading(false)
    }
  }, [formId])

  useEffect(() => { load(page) }, [load, page])

  const totalPages = data ? Math.ceil(data.total / SUBMISSIONS_LIMIT) : 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
        <Button variant="ghost" size="sm" className="-ml-2 shrink-0" onClick={onBack}>
          <ChevronLeftIcon className="size-4" />
          {t('staff.forms.backToForms')}
        </Button>
        <ChevronRightIcon className="size-3.5 text-muted-foreground shrink-0" />
        <span className="text-sm font-medium truncate">{formTitle}</span>
      </div>

      {loading && <Skeleton className="h-48 rounded-xl" />}

      {error !== null && !loading && (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <XCircleIcon className="size-8 text-destructive" />
          <p className="text-sm text-muted-foreground">{error || t('staff.forms.submissionsError')}</p>
          <Button variant="outline" size="sm" onClick={() => load(page)}>
            <RefreshCwIcon data-icon="inline-start" />
            {t('guildOverview.refresh')}
          </Button>
        </div>
      )}

      {data && !loading && (
        <>
          <Card className="py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('staff.forms.submissionId')}</TableHead>
                  <TableHead>{t('staff.forms.discordId')}</TableHead>
                  <TableHead>{t('staff.forms.date')}</TableHead>
                  <TableHead>{t('staff.forms.status')}</TableHead>
                  <TableHead>{t('staff.forms.note')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-10">
                      {t('staff.forms.noSubmissions')}
                    </TableCell>
                  </TableRow>
                ) : (
                  data.items.map((item) => (
                    <TableRow
                      key={item.submission_id}
                      className="cursor-pointer"
                      onClick={() => onSelect(item.submission_id)}
                    >
                      <TableCell className="font-mono text-xs">{item.submission_id}</TableCell>
                      <TableCell className="font-mono text-xs">{item.discord_id}</TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {new Date(item.created_at).toLocaleString()}
                      </TableCell>
                      <TableCell><StatusBadge status={item.status} /></TableCell>
                      <TableCell className="max-w-[180px] truncate text-xs text-muted-foreground">
                        {item.note ?? <span className="opacity-50">—</span>}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{t('staff.forms.pagination', { current: page + 1, total: totalPages, count: data.total })}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeftIcon className="size-4" />
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                  <ChevronRightIcon className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SubmissionDetail({
  submissionId,
  formTitle,
  onBack,
}: {
  submissionId: string
  formTitle: string
  onBack: () => void
}) {
  const { t } = useTranslation()
  const [detail, setDetail] = useState<TallySubmissionDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionStatus, setActionStatus] = useState<TallySubmissionStatus>('pending')
  const [actionNote, setActionNote] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const d = await getTallySubmission(submissionId)
      setDetail(d)
      setActionStatus(d.status)
      setActionNote(d.note ?? '')
    } catch (e) {
      setError(e instanceof Error ? e.message : '')
    } finally {
      setLoading(false)
    }
  }, [submissionId])

  useEffect(() => { load() }, [load])

  const save = async () => {
    setSaving(true)
    try {
      const updated = await updateTallySubmission(submissionId, {
        status: actionStatus,
        note: actionNote,
      })
      setDetail((prev) => prev ? { ...prev, status: updated.status, note: updated.note } : prev)
      toast.success(t('staff.forms.saved'))
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : t('staff.forms.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const visibleAnswers = detail?.answers.filter(
    (a) => !HIDDEN_FIELD_LABELS.includes(a.label.toLowerCase())
  ) ?? []

  const hiddenEmail = detail?.answers.find((a) => a.label.toLowerCase() === 'email')?.value ?? null
  const discordAvatarUrl = detail
    ? `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(detail.discord_id) % 6n)}.png`
    : null

  return (
    <div className="flex flex-col gap-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
        <Button variant="ghost" size="sm" className="-ml-2 shrink-0" onClick={onBack}>
          <ChevronLeftIcon className="size-4" />
          {formTitle}
        </Button>
        <ChevronRightIcon className="size-3.5 text-muted-foreground shrink-0" />
        <span className="text-xs font-mono text-muted-foreground truncate">{submissionId}</span>
      </div>

      {loading && (
        <div className="flex flex-col-reverse gap-6 lg:flex-row lg:items-start">
          <Skeleton className="h-96 flex-1 rounded-xl" />
          <div className="flex flex-col gap-4 lg:w-72 shrink-0">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-56 rounded-xl" />
          </div>
        </div>
      )}

      {error !== null && !loading && (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <XCircleIcon className="size-8 text-destructive" />
          <p className="text-sm text-muted-foreground">{error || t('staff.forms.submissionError')}</p>
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCwIcon data-icon="inline-start" />
            {t('guildOverview.refresh')}
          </Button>
        </div>
      )}

      {detail && !loading && (
        /* flex-col-reverse: on mobile, right panel (info+action) appears ABOVE answers */
        <div className="flex flex-col-reverse gap-6 lg:flex-row lg:items-start">

          {/* LEFT — Answers (flex-1, takes available width) */}
          <div className="flex-1 min-w-0">
            {visibleAnswers.length > 0 ? (
              <Card className="py-0 gap-0">
                <div className="px-6 py-4 border-b">
                  <p className="text-sm font-semibold">{t('staff.forms.answers')}</p>
                </div>
                <div className="divide-y">
                  {visibleAnswers.map((answer) => (
                    <div key={answer.id} className="px-6 py-4">
                      <p className="text-[11px] font-semibold text-muted-foreground mb-2">
                        {answer.label}
                      </p>
                      <p className={cn(
                        "text-sm break-words",
                        (answer.type === 'TEXTAREA' || answer.type === 'INPUT_TEXT') && "whitespace-pre-wrap leading-relaxed"
                      )}>
                        {answer.value || <span className="text-muted-foreground italic">—</span>}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-10">{t('staff.forms.noAnswers')}</p>
            )}
          </div>

          {/* RIGHT — Info + Action (fixed width, sticky on desktop) */}
          <div className="flex flex-col gap-4 lg:w-72 shrink-0 lg:sticky lg:top-0 lg:self-start">

            {/* Info card */}
            <Card>
              <CardContent className="flex flex-col gap-4">
                {/* Avatar + status row */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="size-10 shrink-0">
                      <AvatarImage src={discordAvatarUrl ?? undefined} alt="Discord avatar" />
                      <AvatarFallback className="text-xs">
                        {detail.discord_id.slice(-2)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-muted-foreground leading-none truncate">
                        {detail.discord_id}
                      </p>
                      {hiddenEmail && (
                        <p className="text-xs text-foreground mt-1 truncate" title={hiddenEmail}>
                          {hiddenEmail}
                        </p>
                      )}
                    </div>
                  </div>
                  <StatusBadge status={detail.status} />
                </div>

                {/* Date */}
                <div className="pt-3 border-t">
                  <p className="text-[11px] font-semibold text-muted-foreground mb-1">{t('staff.forms.date')}</p>
                  <p className="text-xs">{new Date(detail.created_at).toLocaleString()}</p>
                </div>
              </CardContent>
            </Card>

            {/* Action card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">{t('staff.forms.action')}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {/* Status segmented control */}
                <div className="inline-flex w-full rounded-xl border bg-muted/40 p-1 gap-0.5">
                  {(['pending', 'done', 'rejected'] as TallySubmissionStatus[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setActionStatus(s)}
                      className={cn(
                        "flex-1 px-2 py-1.5 text-xs font-medium rounded-lg transition-all select-none cursor-pointer",
                        actionStatus === s
                          ? s === 'done'
                            ? "bg-success text-white shadow-sm"
                            : s === 'rejected'
                            ? "bg-destructive text-white shadow-sm"
                            : "bg-info text-white shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-background/80"
                      )}
                    >
                      {t(`staff.forms.statusLabel.${s}`)}
                    </button>
                  ))}
                </div>

                <Textarea
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder={t('staff.forms.notePlaceholder')}
                  className="resize-none text-sm"
                  rows={4}
                />

                <Button onClick={save} disabled={saving} className="w-full" size="sm">
                  {saving && <Spinner data-icon="inline-start" />}
                  {t('staff.forms.save')}
                </Button>
              </CardContent>
            </Card>

          </div>
        </div>
      )}
    </div>
  )
}

function FormsTab() {
  const [view, setView] = useState<FormsView>({ type: 'list' })

  if (view.type === 'submissions') return (
    <FormSubmissions
      formId={view.formId}
      formTitle={view.formTitle}
      onSelect={(id) => setView({ type: 'detail', submissionId: id, formId: view.formId, formTitle: view.formTitle })}
      onBack={() => setView({ type: 'list' })}
    />
  )

  if (view.type === 'detail') return (
    <SubmissionDetail
      submissionId={view.submissionId}
      formTitle={view.formTitle}
      onBack={() => setView({ type: 'submissions', formId: view.formId, formTitle: view.formTitle })}
    />
  )

  return <FormsList onSelect={(form) => setView({ type: 'submissions', formId: form.form_id, formTitle: form.title })} />
}

// ─── Page principale ──────────────────────────────────────────────────────────

export function StaffPage() {
  const { t } = useTranslation()
  const { user } = useGuildContext()
  const [searchParams] = useSearchParams()

  if (!user.is_staff) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[40vh]">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <ShieldIcon className="size-10 text-muted-foreground" />
          <div>
            <p className="font-semibold">{t('staff.accessDenied.title')}</p>
            <p className="text-sm text-muted-foreground mt-1">{t('staff.accessDenied.description')}</p>
          </div>
        </div>
      </div>
    )
  }

  const staffRoles = user.staff_roles ?? []
  // L'onglet demandé s'il est permis pour ces rôles, sinon le premier qui l'est
  // (un Support n'a pas « Statistiques », l'onglet par défaut).
  const activeTab = resolveStaffTab(staffRoles, searchParams.get('tab'))

  if (!activeTab) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[40vh]">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <ShieldIcon className="size-10 text-muted-foreground" />
          <div>
            <p className="font-semibold">{t('staff.noTabAccess.title')}</p>
            <p className="text-sm text-muted-foreground mt-1">{t('staff.noTabAccess.description')}</p>
          </div>
        </div>
      </div>
    )
  }

  // Une page du kit occupe tout l'espace : elle ne se pose pas dans la mise en page des autres.
  if (activeTab === 'cases') return <CasesTab />
  if (activeTab === 'team') return <TeamPanel />

  return (
    <div className="flex flex-col gap-6">
      {/* Contenu de l'onglet actif — navigation gérée par la sidebar */}
      {activeTab === 'stats' && <StatsTab staffRoles={staffRoles} />}
      {/* Statistiques internes (collecte du bot) — distinctes de l'onglet
          « Statistiques », qui n'est qu'un COUNT(*) sur les tables métier. */}
      {activeTab === 'analytics' && <StatsPanel />}
      {activeTab === 'users' && <UsersTab />}
      {activeTab === 'guilds' && <GuildsTab />}
      {activeTab === 'forms' && <FormsTab />}
      {activeTab === 'automod_budget' && <AutomodBudgetPanel />}
    </div>
  )
}
