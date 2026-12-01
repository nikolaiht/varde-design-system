// How long the scorer waits, in milliseconds. These limits are part of what a score means: a
// screen that needs longer than one of them fails where a quicker one passes. They are set well
// above what a page of the built application needs on a machine that is busy with other work, so
// that short of them a result is the same on a fast machine and a slow one. Changing one changes
// the scorer, and runs scored before and after are not compared.

/** A navigation: from asking the server for the page to the page having loaded. */
export const NAVIGATION_TIMEOUT = 60_000

/** From the page having loaded to the application having taken over the markup the server sent. */
export const HYDRATION_TIMEOUT = 30_000

/** An action of an acceptance check, such as a click: the wait for what it acts on. */
export const ACTION_TIMEOUT = 10_000

/** An assertion of an acceptance check: the wait for what it expects. */
export const ASSERTION_TIMEOUT = 10_000
