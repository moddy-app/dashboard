import type { TFunction } from "i18next"

import type { Tone } from "@/components/kit"
import { BanIcon, CheckIcon, DurationIcon } from "@/components/kit/icons"
import type { AppealStatus } from "@/types/sanction-appeals"

const STATUS = {
  pending: { icon: DurationIcon, tone: "warning" as Tone },
  accepted: { icon: CheckIcon, tone: "success" as Tone },
  refused: { icon: BanIcon, tone: "danger" as Tone },
}

export function describeAppeal(status: AppealStatus, t: TFunction) {
  return { ...STATUS[status], label: t(`appeals.status.${status}`) }
}
