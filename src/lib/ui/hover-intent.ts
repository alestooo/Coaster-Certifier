/**
 * Cuándo una manija «está apuntada» para mostrar su lectura: el mouse o el
 * lápiz encima (el tacto no tiene «pasar por encima»: tocar es elegir), o el
 * foco del teclado. El foco que deja un clic no cuenta.
 */
export function canHover(event: PointerEvent): boolean {
  return event.pointerType === "mouse" || event.pointerType === "pen";
}

export function isKeyboardFocus(event: FocusEvent): boolean {
  return event.currentTarget instanceof Element && event.currentTarget.matches(":focus-visible");
}
