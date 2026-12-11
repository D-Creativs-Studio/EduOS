// One shared lock on page scrolling. Several things can hold it at once (the
// product tour, the desktop Messages layout); the page scrolls again only
// when the last one lets go. Saving and restoring `overflow` separately in
// each would let one restore another's "hidden" and leave the page stuck.

let holders = 0

/** Stops the page scrolling. Call the returned function to let go. */
export function lockPageScroll() {
  holders += 1
  document.documentElement.style.overflow = 'hidden'
  let released = false
  return () => {
    if (released) return
    released = true
    holders -= 1
    if (holders === 0) document.documentElement.style.overflow = ''
  }
}

/**
 * Safety net, run on every page change: if nothing holds the lock, make sure
 * the page can scroll (a hot reload in development can drop a release).
 */
export function clearStrayScrollLock() {
  if (holders === 0) document.documentElement.style.overflow = ''
}
