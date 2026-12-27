import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Pages passées sur le kit (src/components/kit, voir docs/design-system.md).
// Ajouter une page ici dès qu'elle est migrée : elle ne peut plus rien dessiner
// elle-même, seulement assembler des briques.
const KIT_PAGES = [
  'src/pages/design/samples/**/*.tsx',
  'src/pages/modules/*.tsx',
  'src/pages/GuildOverviewPage.tsx',
  'src/pages/GuildTeamPage.tsx',
  'src/components/staff/*.tsx',
  'src/pages/RecruitmentPage.tsx',
  'src/pages/JobPage.tsx',
  'src/components/recruitment/*.tsx',
  'src/pages/GuildSelectionView.tsx',
  'src/pages/GuildSettingsPage.tsx',
  'src/components/tickets/config/**/*.tsx',
  'src/components/automod/*-views.tsx',
  'src/components/rewards/*-views.tsx',
  'src/components/welcome/*-views.tsx',
  'src/components/temp-voice/*-views.tsx',
  'src/components/tickets/ticket-lists.tsx',
  'src/pages/GuildTicketsPage.tsx',
  'src/pages/GuildMessagesPage.tsx',
  'src/components/messages/{composer,inspector-views}.tsx',
  'src/pages/GuildAppealsPage.tsx',
  'src/pages/GuildSurveillancePage.tsx',
  'src/components/appeals/*.tsx',
  'src/components/cases/case-appeal.tsx',
  'src/pages/TranscriptPage.tsx',
  'src/components/settings/*.tsx',
  'src/components/cases/case{s-browser,-row,-detail,-activity,-evidence,-forms,-filter}.tsx',
  'src/pages/GuildCasesPage.tsx',
  'src/pages/MyCasesPage.tsx',
  'src/components/violations/*.tsx',
  'src/pages/ViolationsPage.tsx',
  'src/pages/SuspendedPage.tsx',
]

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    files: KIT_PAGES,
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['@/components/ui/*', '@/components/pickers', '@/components/pickers/*'],
            message: "Une page n'utilise que les briques de @/components/kit. S'il en manque une, l'ajouter au kit.",
          },
          {
            group: ['@/components/icons', '~icons/*'],
            message: 'Les icônes viennent de @/components/kit/icons.',
          },
          {
            group: ['@/components/kit/*', '!@/components/kit/icons'],
            message: 'Importer depuis @/components/kit.',
          },
        ],
      }],
      'no-restricted-syntax': ['error',
        {
          selector: 'JSXAttribute[name.name=/^(className|style)$/]',
          message: "Pas de style dans une page : c'est le kit qui décide des marges, des tailles et des couleurs.",
        },
        {
          selector: 'JSXOpeningElement > JSXIdentifier[name=/^[a-z]/]',
          message: 'Pas de balise HTML dans une page : utiliser une brique de @/components/kit.',
        },
      ],
    },
  },
])
