import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import { SettingsWindow } from "@/components/kit"
import { AiIcon, BellIcon, CrownIcon, HelpIcon, KeyboardIcon, LockIcon, PaletteIcon, SettingsIcon, UserIcon } from "@/components/kit/icons"
import { BillingView } from "@/components/settings/billing-view"
import {
  AccountView,
  AppearanceView,
  BrocoliView,
  GeneralView,
  HelpView,
  NotificationsView,
  PrivacyView,
  ShortcutsView,
} from "@/components/settings/views"
import { useAiStatus } from "@/hooks/useAiStatus"
import type { User } from "@/lib/auth"

interface SettingsDialogProps {
  /** Section affichée ; `null` laisse choisir la fenêtre. */
  section: string | null
  onSectionChange: (section: string | null) => void
  onClose: () => void
  user: User
  onLogout: () => void
  onOpenInbox: () => void
}

/** Les paramètres de la personne connectée. Chaque choix s'applique tout de suite. */
export function SettingsDialog({ section, onSectionChange, onClose, user, onLogout, onOpenInbox }: SettingsDialogProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { enabled: hasBrocoli } = useAiStatus()
  const leave = (then: () => void) => () => {
    onClose()
    then()
  }

  return (
    <SettingsWindow
      title={t("settings.title")}
      current={section}
      onCurrentChange={onSectionChange}
      onClose={onClose}
      sections={[
        { id: "account", label: t("settings.sections.account"), icon: UserIcon },
        { id: "general", label: t("settings.sections.general"), icon: SettingsIcon },
        { id: "appearance", label: t("settings.sections.appearance"), icon: PaletteIcon },
        { id: "notifications", label: t("settings.sections.notifications"), icon: BellIcon },
        ...(hasBrocoli ? [{ id: "brocoli", label: t("brocoli.title"), icon: AiIcon }] : []),
        { id: "shortcuts", label: t("settings.sections.shortcuts"), icon: KeyboardIcon },
        { id: "billing", label: t("settings.sections.billing"), icon: CrownIcon },
        { id: "privacy", label: t("settings.sections.privacy"), icon: LockIcon },
        { id: "help", label: t("settings.sections.help"), icon: HelpIcon },
      ]}
    >
      {(id) => {
        switch (id) {
          case "general":
            return <GeneralView />
          case "appearance":
            return <AppearanceView />
          case "notifications":
            return <NotificationsView onOpenInbox={leave(onOpenInbox)} />
          case "brocoli":
            return <BrocoliView />
          case "shortcuts":
            return <ShortcutsView />
          case "billing":
            return <BillingView user={user} onDiscover={leave(() => navigate("/premium"))} />
          case "privacy":
            return <PrivacyView />
          case "help":
            return <HelpView />
          default:
            return <AccountView user={user} onClose={onClose} onLogout={leave(onLogout)} />
        }
      }}
    </SettingsWindow>
  )
}
