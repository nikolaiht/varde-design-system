// The theme of the site. Varde has two themes, and a document shows the one its root element
// names in `data-theme`, or the one the system asks for when the attribute is absent: that is the
// mechanism of `@varde/tokens`, and the only one used here. What is added is a choice the reader
// makes, kept in the browser so every page, and every example in its frame, follows it.

/** What a reader can choose: one of the two themes, or to follow the system. */
export type ThemeChoice = 'system' | 'light' | 'dark'

/** The key the choice is stored under. The script in `nuxt.config.ts` reads the same key. */
const STORAGE_KEY = 'varde-theme'

function storedChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    // Storage that cannot be read, as in a browser that blocks it, is a reader with no choice made.
    return 'system'
  }
}

function applyChoice(choice: ThemeChoice): void {
  if (choice === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = choice
}

/** The choice, and the way to change it. The choice is `system` until the page has mounted. */
export function useTheme() {
  const choice = useState<ThemeChoice>('theme-choice', () => 'system')

  function choose(next: ThemeChoice): void {
    choice.value = next
    applyChoice(next)
    try {
      if (next === 'system') localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // The choice still holds for this page. It is only not remembered.
    }
  }

  return { choice, choose }
}

/**
 * Keeps this document on the stored choice: read once it has mounted, and again whenever another
 * document of the site changes it. That is how an example in a frame follows the page around it.
 * Call it once, in the root component.
 */
export function useThemeSync(): void {
  const { choice } = useTheme()

  function follow(): void {
    choice.value = storedChoice()
    applyChoice(choice.value)
  }

  function onStorage(event: StorageEvent): void {
    // `key` is `null` when the whole storage was cleared.
    if (event.key === STORAGE_KEY || event.key === null) follow()
  }

  onMounted(() => {
    follow()
    window.addEventListener('storage', onStorage)
  })
  onBeforeUnmount(() => window.removeEventListener('storage', onStorage))
}
