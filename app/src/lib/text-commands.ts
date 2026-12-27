/** Miroir de la règle du backend : visible, sans espace, ni mention ni `/` en tête. */
export function isValidPrefix(prefix: string, maxLength: number): boolean {
  return (
    prefix.length > 0 &&
    [...prefix].length <= maxLength &&
    !/[\s\p{C}]/u.test(prefix) &&
    !prefix.startsWith("/") &&
    !prefix.startsWith("<@")
  )
}
