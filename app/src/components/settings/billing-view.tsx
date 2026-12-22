import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Action, ActionRow, ConfirmDialog, ErrorState, GuildAddRow, LinkRow, ModalFields, ModalSkeleton, Notice } from "@/components/kit"
import { useSanctions } from "@/contexts/SanctionContext"
import { invalidatePremiumGuilds } from "@/hooks/usePremiumGuilds"
import { ApiError, getGuildIconUrl, type User } from "@/lib/auth"
import { showSanctionToast } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { asSanctionError, levelRank } from "@/lib/sanctions"
import { addSubscriptionServer, getSubscriptionStatus, openBillingPortal, removeSubscriptionServer } from "@/services/guilds"
import type { SubscriptionData } from "@/types/api"

interface BillingViewProps {
  user: User
  onDiscover: () => void
}

export function BillingView({ user, onDiscover }: BillingViewProps) {
  const { t, i18n } = useTranslation()
  const { user: sanction, guildLevel, isExempt } = useSanctions()
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null)
  const [failed, setFailed] = useState(false)
  const [opening, setOpening] = useState(false)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)

  const load = useCallback(() => {
    getSubscriptionStatus()
      .then((data) => {
        setSubscription(data)
        setFailed(false)
      })
      .catch((e) => {
        logger.error("billing", "Could not load the subscription", e)
        setFailed(true)
      })
  }, [])
  useEffect(load, [load])

  if (failed) return <ErrorState message={t("settings.billing.loadError")} onRetry={load} />
  if (!subscription) return <ModalSkeleton />

  const openPortal = async () => {
    setOpening(true)
    try {
      window.location.href = await openBillingPortal()
    } catch {
      toast.error(t("settings.billing.portalError"))
      setOpening(false)
    }
  }

  const add = async (guildId: string) => {
    setAdding(true)
    try {
      const added = await addSubscriptionServer(guildId)
      setSubscription((s) => s && { ...s, servers: [...s.servers, added] })
      invalidatePremiumGuilds()
    } catch (e) {
      const blocked = asSanctionError(e)
      if (blocked) showSanctionToast(blocked)
      else if (e instanceof ApiError && e.status === 409) toast.error(t("settings.billing.servers.alreadyLinked"))
      else if (e instanceof ApiError && e.isForbidden) toast.error(t("settings.billing.servers.addForbidden"))
      else toast.error(t("settings.billing.servers.addError"))
    } finally {
      setAdding(false)
    }
  }

  const remove = async (guildId: string) => {
    try {
      await removeSubscriptionServer(guildId)
    } catch (e) {
      toast.error(t("settings.billing.servers.removeError"))
      throw e
    }
    setSubscription((s) => s && { ...s, servers: s.servers.filter((x) => x.server_id !== guildId) })
    invalidatePremiumGuilds()
  }

  // Une sanction n'empêche jamais de gérer ou de résilier ce qui est déjà payé.
  const hasBilling = Boolean(subscription.tier || subscription.stripe_customer_id)
  const locked = !isExempt && sanction.restricted
  const { servers, max_servers: max, is_active: active, expires_at: expires } = subscription
  const linked = new Set(servers.map((s) => s.server_id))
  const guildOf = (id: string) => user.guilds.find((g) => String(g.id) === id)
  const nameOf = (id: string) => guildOf(id)?.name ?? id

  return (
    <>
      {subscription.blocked_by_global_sanction && (
        <Notice tone="warning" title={t("violations.premiumSuspendedTitle")}>
          {t("violations.premiumSuspendedDescription")}
        </Notice>
      )}

      <ModalFields>
        {hasBilling ? (
          <ActionRow
            label={subscription.tier ? t("settings.billing.plan", { tier: t(`settings.billing.tier.${subscription.tier}`) }) : "Moddy Max"}
            description={
              active && expires
                ? t("settings.billing.renewsAt", { date: new Date(expires).toLocaleDateString(i18n.language, { dateStyle: "long" }) })
                : active
                  ? undefined
                  : t("settings.billing.inactive")
            }
          >
            <Action label={t("settings.billing.manageButton")} onClick={openPortal} pending={opening} />
          </ActionRow>
        ) : locked ? (
          <ActionRow label={t("settings.billing.none")} description={t("violations.premiumBlocked")} />
        ) : (
          <LinkRow label={t("settings.billing.none")} description={t("settings.billing.discover")} onClick={onDiscover} />
        )}
      </ModalFields>

      {active && (
        <ModalFields title={t("settings.billing.servers.title")} note={t("settings.billing.servers.usage", { count: servers.length, max })}>
          {servers.map(({ server_id: id }) => (
            <ActionRow key={id} label={nameOf(id)} image={getGuildIconUrl(id, guildOf(id)?.icon ?? null)}>
              <Action label={t("settings.billing.servers.remove")} onClick={() => setRemoving(id)} />
            </ActionRow>
          ))}
          {locked ? (
            <ActionRow label={t("settings.billing.servers.add")} description={t("violations.premiumBlocked")} />
          ) : (
            servers.length < max && (
              <GuildAddRow
                label={t("settings.billing.servers.add")}
                guilds={user.guilds.filter((g) => !linked.has(String(g.id)))}
                onPick={add}
                disabledReason={(id) =>
                  !isExempt && levelRank(guildLevel(id)) >= levelRank("limited") ? t("settings.billing.servers.sanctioned") : null
                }
                disabled={adding}
              />
            )
          )}
        </ModalFields>
      )}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("settings.billing.servers.removeTitle", { name: removing ? nameOf(removing) : "" })}
        description={t("settings.billing.servers.removeDescription")}
        action={t("settings.billing.servers.remove")}
        onConfirm={() => remove(removing!)}
      />
    </>
  )
}
