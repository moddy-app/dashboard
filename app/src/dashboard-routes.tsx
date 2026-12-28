import { Navigate, type RouteObject } from "react-router-dom"

import { GuildSelectionView } from "@/pages/GuildSelectionView"
import { MyCasesPage } from "@/pages/MyCasesPage"
import { ViolationsPage } from "@/pages/ViolationsPage"
import { GuildOverviewPage } from "@/pages/GuildOverviewPage"
import { GuildCasesPage } from "@/pages/GuildCasesPage"
import { GuildTicketsPage } from "@/pages/GuildTicketsPage"
import { GuildAppealsPage } from "@/pages/GuildAppealsPage"
import { GuildRecruitmentPage } from "@/pages/GuildRecruitmentPage"
import { GuildTeamPage } from "@/pages/GuildTeamPage"
import { TeamPage } from "@/pages/modules/TeamPage"
import { LegacyRecruitment } from "@/pages/LegacyRecruitment"
import { GuildMessagesPage } from "@/pages/GuildMessagesPage"
import { GuildSettingsPage } from "@/pages/GuildSettingsPage"
import { BrocoliPage } from "@/pages/BrocoliPage"
import { StarboardPage } from "@/pages/modules/StarboardPage"
import { WelcomePage } from "@/pages/modules/WelcomePage"
import { AutoRolePage } from "@/pages/modules/AutoRolePage"
import { AdaptiveSlowmodePage } from "@/pages/modules/AdaptiveSlowmodePage"
import { CommandOnlyPage } from "@/pages/modules/CommandOnlyPage"
import { SocialNotificationsPage } from "@/pages/modules/SocialNotificationsPage"
import { AutomodAiPage } from "@/pages/modules/AutomodAiPage"
import { BotCustomizationPage } from "@/pages/modules/BotCustomizationPage"
import { AltGuardPage } from "@/pages/modules/AltGuardPage"
import { LogsPage } from "@/pages/modules/LogsPage"
import { TicketsPage } from "@/pages/modules/TicketsPage"
import { MemberApplicationsPage } from "@/pages/modules/MemberApplicationsPage"
import { BumpReminderPage } from "@/pages/modules/BumpReminderPage"
import { TempVoicePage } from "@/pages/modules/TempVoicePage"
import { EconomyPage } from "@/pages/modules/EconomyPage"
import { LevelsPage } from "@/pages/modules/LevelsPage"
import { SanctionAppealsPage } from "@/pages/modules/SanctionAppealsPage"
import { SurveillancePage } from "@/pages/modules/SurveillancePage"
import { GuildSurveillancePage } from "@/pages/GuildSurveillancePage"
import { StaffPage } from "@/pages/StaffPage"
import { PremiumPage } from "@/pages/PremiumPage"
import { BillingRedirectPage } from "@/pages/BillingRedirectPage"

/** Pages affichées dans le cadre du dashboard (barre latérale, fil d'Ariane, onglets). */
export const dashboardRoutes: RouteObject[] = [
  { index: true, element: <GuildSelectionView /> },
  { path: "cases", element: <MyCasesPage /> },
  { path: "violations", element: <ViolationsPage /> },
  { path: "servers/:guildId", element: <GuildOverviewPage /> },
  { path: "servers/:guildId/cases", element: <GuildCasesPage /> },
  { path: "servers/:guildId/tickets", element: <GuildTicketsPage /> },
  { path: "servers/:guildId/appeals", element: <GuildAppealsPage /> },
  { path: "servers/:guildId/team", element: <GuildTeamPage /> },
  { path: "servers/:guildId/recruitment", element: <GuildRecruitmentPage /> },
  { path: "servers/:guildId/surveillance", element: <GuildSurveillancePage /> },
  { path: "servers/:guildId/messages", element: <GuildMessagesPage /> },
  { path: "servers/:guildId/settings", element: <GuildSettingsPage /> },
  { path: "servers/:guildId/brocoli", element: <BrocoliPage /> },
  { path: "servers/:guildId/modules/starboard", element: <StarboardPage /> },
  { path: "servers/:guildId/modules/welcome_channel", element: <WelcomePage /> },
  { path: "servers/:guildId/modules/welcome_dm", element: <Navigate to="../welcome_channel" relative="path" replace /> },
  { path: "servers/:guildId/modules/auto_role", element: <AutoRolePage /> },
  // Ancien module `logging`, retiré : les liens existants basculent sur `logs`.
  { path: "servers/:guildId/modules/logging", element: <Navigate to="../logs" relative="path" replace /> },
  { path: "servers/:guildId/modules/adaptive_slowmode", element: <AdaptiveSlowmodePage /> },
  { path: "servers/:guildId/modules/command_only", element: <CommandOnlyPage /> },
  { path: "servers/:guildId/modules/social_notifications", element: <SocialNotificationsPage /> },
  { path: "servers/:guildId/modules/automod_ai", element: <AutomodAiPage /> },
  { path: "servers/:guildId/modules/bot_customization", element: <BotCustomizationPage /> },
  { path: "servers/:guildId/modules/altguard", element: <AltGuardPage /> },
  { path: "servers/:guildId/modules/logs", element: <LogsPage /> },
  { path: "servers/:guildId/modules/tickets", element: <TicketsPage /> },
  { path: "servers/:guildId/modules/member_applications", element: <MemberApplicationsPage /> },
  { path: "servers/:guildId/modules/bump_reminder", element: <BumpReminderPage /> },
  { path: "servers/:guildId/modules/temp_voice", element: <TempVoicePage /> },
  { path: "servers/:guildId/modules/levels", element: <LevelsPage /> },
  { path: "servers/:guildId/modules/economy", element: <EconomyPage /> },
  { path: "servers/:guildId/modules/sanction_appeals", element: <SanctionAppealsPage /> },
  { path: "servers/:guildId/modules/staff", element: <TeamPage /> },
  { path: "servers/:guildId/modules/recruitment", element: <LegacyRecruitment to="modules/staff" view="recruitment" /> },
  { path: "servers/:guildId/modules/surveillance", element: <SurveillancePage /> },
  { path: "staff", element: <StaffPage /> },
  { path: "premium", element: <PremiumPage /> },
  { path: "billing", element: <BillingRedirectPage /> },
  { path: "select-premium-servers", element: <Navigate to="/?openSettings=billing" replace /> },
]
