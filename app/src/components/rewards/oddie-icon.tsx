import type { SVGProps } from "react"

import oddie from "@/assets/oddie.svg"

/** La pièce des Oddies, dans ses vraies couleurs. */
export function OddieIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 512 512" {...props}>
      <image href={oddie} width="512" height="512" />
    </svg>
  )
}
