/** The scenario the page is shown in, from `?scenario=`. `default` when there is none. */
export function useScenario(): string {
  const { scenario } = useRoute().query
  const first = Array.isArray(scenario) ? scenario[0] : scenario
  return first || 'default'
}
