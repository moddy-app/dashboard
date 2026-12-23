import { useTranslation } from "react-i18next"

import { InfoRow, Modal, ModalFields } from "@/components/kit"

interface ContestDialogProps {
  references: string[]
  url: string
  onClose: () => void
}

/** Aucune contestation ne part d'ici : on dit où aller, et quoi y donner. */
export function ContestDialog({ references, url, onClose }: ContestDialogProps) {
  const { t } = useTranslation()
  return (
    <Modal
      title={t("violations.contest.title")}
      description={t("violations.contest.description")}
      onClose={onClose}
      submit={{
        label: t("violations.contest.open"),
        onClick: () => {
          window.open(url, "_blank", "noopener,noreferrer")
          onClose()
        },
      }}
    >
      <ModalFields>
        {references.length > 0 && (
          <InfoRow label={t("violations.contest.reference", { count: references.length })} value={references.join(", ")} />
        )}
        <InfoRow label={t("violations.contest.meanwhile")} value={t("violations.contest.stays")} />
      </ModalFields>
    </Modal>
  )
}
