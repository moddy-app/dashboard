import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { Action, ActionRow, ChoiceRow, DangerRow, InfoRow, LinkRow, ModalFields, SelectRow, ShortcutRow, SwitchRow } from "@/components/kit"
import { useTheme } from "@/components/theme-provider"
import { useAiStatus } from "@/hooks/useAiStatus"
import { getAvatarUrl, getDisplayName, refreshGuilds, type User } from "@/lib/auth"
import { browserNotificationsSupported, showBrowserNotification } from "@/lib/browser-notifications"
import { clearBrowserData, detectBrowserLanguage, setPreferences, usePreference } from "@/lib/preferences"
import { TERMS_URL } from "@/lib/sanctions"
import type { AiMode } from "@/types/ai"

const openExternal = (url: string) => window.open(url, "_blank", "noopener,noreferrer")

/* ----------------------------------------------------------------- compte */

interface AccountViewProps {
  user: User
  onClose: () => void
  onLogout: () => void
}

export function AccountView({ user, onClose, onLogout }: AccountViewProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [refreshing, setRefreshing] = useState(false)
  const open = (path: string) => {
    onClose()
    navigate(path)
  }

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(user.user_id)
      toast.success(t("settings.account.idCopied"))
    } catch {
      toast.info(user.user_id)
    }
  }

  const refresh = async () => {
    setRefreshing(true)
    try {
      await refreshGuilds()
      window.location.reload()
    } catch {
      toast.error(t("settings.account.refreshError"))
      setRefreshing(false)
    }
  }

  return (
    <>
      <ModalFields>
        <ActionRow
          label={getDisplayName(user)}
          description={`@${user.username}`}
          image={getAvatarUrl(user.user_id, user.avatar, user.avatar_url)}
        >
          <Action label={t("settings.account.copyId")} onClick={copyId} />
        </ActionRow>
        {user.email && <InfoRow label={t("settings.account.email")} value={user.email} />}
        <ActionRow label={t("settings.account.servers")} description={t("settings.account.serversHint")}>
          <Action label={t("settings.account.refresh")} onClick={refresh} pending={refreshing} />
        </ActionRow>
      </ModalFields>
      <ModalFields>
        <LinkRow label={t("navUser.myPunishments")} description={t("settings.account.casesHint")} onClick={() => open("/cases")} />
        <LinkRow label={t("violations.title")} description={t("settings.account.violationsHint")} onClick={() => open("/violations")} />
      </ModalFields>
      <ModalFields>
        <ActionRow label={t("settings.account.session")}>
          <Action label={t("navUser.logOut")} onClick={onLogout} />
        </ActionRow>
      </ModalFields>
    </>
  )
}

/* ---------------------------------------------------------------- général */

const LANGUAGES = ["en", "fr"]

export function GeneralView() {
  const { t, i18n } = useTranslation()
  const language = usePreference("language")
  const startPage = usePreference("startPage")
  const sidebar = usePreference("sidebar")
  const welcome = usePreference("welcomeToast")

  const changeLanguage = (next: string) => {
    const chosen = next === "auto" ? undefined : next
    setPreferences({ language: chosen })
    void i18n.changeLanguage(chosen ?? detectBrowserLanguage(LANGUAGES, "en"))
  }

  return (
    <>
      <ModalFields>
        <SelectRow
          label={t("settings.general.language")}
          description={t("settings.general.languageHint")}
          value={language ?? "auto"}
          onChange={changeLanguage}
          options={[
            { value: "auto", label: t("settings.general.languageAuto") },
            { value: "en", label: "English" },
            { value: "fr", label: "Français" },
          ]}
        />
      </ModalFields>
      <ModalFields title={t("settings.general.arrival")}>
        <SelectRow
          label={t("settings.general.startPage")}
          value={startPage ?? "servers"}
          onChange={(v) => setPreferences({ startPage: v === "last" ? "last" : undefined })}
          options={[
            { value: "servers", label: t("settings.general.startServers") },
            { value: "last", label: t("settings.general.startLast") },
          ]}
        />
        <SelectRow
          label={t("settings.general.sidebar")}
          value={sidebar ?? "open"}
          onChange={(v) => setPreferences({ sidebar: v === "closed" || v === "last" ? v : undefined })}
          options={[
            { value: "open", label: t("settings.general.sidebarOpen") },
            { value: "closed", label: t("settings.general.sidebarClosed") },
            { value: "last", label: t("settings.general.sidebarLast") },
          ]}
        />
        <SwitchRow
          label={t("settings.general.welcome")}
          value={welcome !== false}
          onChange={(on) => setPreferences({ welcomeToast: on ? undefined : false })}
        />
      </ModalFields>
    </>
  )
}

/* -------------------------------------------------------------- apparence */

export function AppearanceView() {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()
  const textSize = usePreference("textSize")
  const motion = usePreference("motion")

  return (
    <ModalFields>
      <ChoiceRow
        label={t("settings.appearance.theme")}
        value={theme}
        onChange={setTheme}
        options={[
          { value: "system", label: t("settings.appearance.themeAuto") },
          { value: "light", label: t("settings.appearance.themeLight") },
          { value: "dark", label: t("settings.appearance.themeDark") },
        ]}
      />
      <ChoiceRow
        label={t("settings.appearance.textSize")}
        value={textSize ?? "normal"}
        onChange={(v) => setPreferences({ textSize: v === "normal" ? undefined : v })}
        options={[
          { value: "normal", label: t("settings.appearance.textNormal") },
          { value: "large", label: t("settings.appearance.textLarge") },
          { value: "larger", label: t("settings.appearance.textLarger") },
        ]}
      />
      <SwitchRow
        label={t("settings.appearance.motion")}
        description={t("settings.appearance.motionHint")}
        value={motion === "reduced"}
        onChange={(on) => setPreferences({ motion: on ? "reduced" : undefined })}
      />
    </ModalFields>
  )
}

/* ---------------------------------------------------------- notifications */

export function NotificationsView({ onOpenInbox }: { onOpenInbox: () => void }) {
  const { t } = useTranslation()
  const badge = usePreference("notificationBadge")
  const enabled = usePreference("browserNotifications") === true
  const [error, setError] = useState<string>()
  // L'autorisation se retire aussi dans le navigateur, sans passer par ici.
  const active = enabled && browserNotificationsSupported() && Notification.permission === "granted"

  const toggle = async (on: boolean) => {
    setError(undefined)
    if (!on) return setPreferences({ browserNotifications: undefined })
    if (!browserNotificationsSupported()) return setError(t("settings.notifications.unsupported"))
    if ((await Notification.requestPermission()) !== "granted") return setError(t("settings.notifications.denied"))
    // Le premier message prouve que ça marche, et révèle les navigateurs qui refusent.
    if (!showBrowserNotification("Moddy", t("settings.notifications.test"), "moddy-test")) {
      return setError(t("settings.notifications.unsupported"))
    }
    setPreferences({ browserNotifications: true })
  }

  return (
    <>
      <ModalFields>
        <SwitchRow
          label={t("settings.notifications.badge")}
          description={t("settings.notifications.badgeHint")}
          value={badge !== false}
          onChange={(on) => setPreferences({ notificationBadge: on ? undefined : false })}
        />
        <SwitchRow
          label={t("settings.notifications.browser")}
          description={t("settings.notifications.browserHint")}
          error={error}
          value={active}
          onChange={(on) => void toggle(on)}
        />
      </ModalFields>
      <ModalFields>
        <LinkRow label={t("settings.notifications.inbox")} onClick={onOpenInbox} />
      </ModalFields>
    </>
  )
}

/* ---------------------------------------------------------------- brocoli */

export function BrocoliView() {
  const { t } = useTranslation()
  const { status } = useAiStatus()
  const send = usePreference("brocoliSend")
  const mode = usePreference("brocoliMode")
  const modes = status?.modes ?? []
  const current = (mode && modes.includes(mode) ? mode : status?.default_mode) ?? "ask"
  const mod = isMac ? "⌘" : "Ctrl"

  return (
    <ModalFields>
      <SelectRow
        label={t("settings.brocoli.mode")}
        description={t(`brocoli.mode.${current}.description`)}
        value={current}
        onChange={(v) => setPreferences({ brocoliMode: v as AiMode })}
        options={modes.map((m) => ({ value: m, label: t(`brocoli.mode.${m}.label`) }))}
      />
      <SelectRow
        label={t("settings.brocoli.send")}
        description={t(send ? "settings.brocoli.newlineEnter" : "settings.brocoli.newlineShift")}
        value={send ?? "enter"}
        onChange={(v) => setPreferences({ brocoliSend: v === "modifier" ? "modifier" : undefined })}
        options={[
          { value: "enter", label: t("settings.keys.enter") },
          { value: "modifier", label: `${mod} + ${t("settings.keys.enter")}` },
        ]}
      />
    </ModalFields>
  )
}

/* ------------------------------------------------------------- raccourcis */

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

export function ShortcutsView() {
  const { t } = useTranslation()
  const mod = isMac ? "⌘" : "Ctrl"
  return (
    <ModalFields>
      <ShortcutRow label={t("settings.shortcuts.search")} keys={[mod, "K"]} />
      <ShortcutRow label={t("settings.shortcuts.sidebar")} keys={[mod, "B"]} />
      <ShortcutRow label={t("settings.shortcuts.newTab")} keys={[mod, t("settings.keys.click")]} />
      <ShortcutRow label={t("settings.shortcuts.close")} keys={[t("settings.keys.escape")]} />
    </ModalFields>
  )
}

/* -------------------------------------------------------- confidentialité */

export function PrivacyView() {
  const { t } = useTranslation()
  const reports = usePreference("errorReports")
  return (
    <>
      <ModalFields>
        <SwitchRow
          label={t("settings.privacy.reports")}
          description={t("settings.privacy.reportsHint")}
          value={reports !== false}
          onChange={(on) => setPreferences({ errorReports: on ? undefined : false })}
        />
        <LinkRow label={t("settings.privacy.terms")} onClick={() => openExternal(TERMS_URL)} />
      </ModalFields>
      <ModalFields>
        <DangerRow
          label={t("settings.privacy.clear")}
          description={t("settings.privacy.clearHint")}
          action={t("settings.privacy.clearAction")}
          confirm={{ title: t("settings.privacy.clearTitle"), description: t("settings.privacy.clearDescription") }}
          onConfirm={() => {
            clearBrowserData()
            window.location.reload()
          }}
        />
      </ModalFields>
    </>
  )
}

/* ------------------------------------------------------------------- aide */

export function HelpView() {
  const { t } = useTranslation()
  return (
    <ModalFields>
      <LinkRow label={t("settings.help.support")} description={t("settings.help.supportHint")} onClick={() => openExternal("https://moddy.app/support")} />
      <LinkRow label={t("sidebar.documentation")} onClick={() => openExternal("https://docs.moddy.app")} />
      <LinkRow label={t("settings.help.status")} description={t("settings.help.statusHint")} onClick={() => openExternal("https://status.moddy.app")} />
    </ModalFields>
  )
}
