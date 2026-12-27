import { ButtonsIcon, FoldIcon, FrameIcon, ImageIcon, ListIcon, SectionIcon, SeparatorIcon, TextIcon } from "@/components/kit/icons"
import type { KitIcon } from "@/components/kit/types"
import type { BlockType, ButtonStyle } from "@/lib/custom-messages"

export const BLOCK_ICONS: Record<BlockType, KitIcon> = {
  text: TextIcon,
  section: SectionIcon,
  buttons: ButtonsIcon,
  select: ListIcon,
  gallery: ImageIcon,
  separator: SeparatorIcon,
  collapsible: FoldIcon,
  container: FrameIcon,
}

/** Les couleurs que Discord donne à ses boutons. */
export const BUTTON_COLORS: Record<ButtonStyle, string> = {
  secondary: "#4e5058",
  primary: "#5865f2",
  success: "#008545",
  danger: "#d22d39",
}
