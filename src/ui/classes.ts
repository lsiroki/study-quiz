/** Joins the class names that are set: `classes('tile', dragging && 'tile-dragging')`. */
export function classes(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}
