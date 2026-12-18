export function restartAnimation(el: Element, className: string) {
  el.classList.remove(className)
  // eslint-disable-next-line local/no-comments
  // Reading layout here makes the browser drop the running animation, so adding the class plays it again.
  void el.getBoundingClientRect()
  el.classList.add(className)
}
