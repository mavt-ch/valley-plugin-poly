import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { createKit } from './kit'
import { hiddenTabsOf, modeTitleKey, shownTabs, sidebarModeOf, tabOrderOf, type Mode } from './views'

/** Settings → Poly: one section per feature, each opening with whether its icon shows in the sidebar's tab row. */
const SECTIONS: Mode[] = ['menu', 'campus', 'elink', 'polybox', 'news']
const PRICES = [['all', 'prices.all'], ['students', 'price.students'], ['internal', 'price.internal'], ['external', 'price.external']] as const
type Diet = 'vegan' | 'vegetarian' | 'none'
/** The Diet choice fills the control column like the Prices field above it, its three options sharing the width (8 Dec). */
export const SETTINGS_CSS = `
.poly-settings-menu .settings-segmented { display: flex; width: 100%; }
.poly-settings-menu .settings-segmented-option { flex: 1 1 0; text-align: center; }
`
const DIETS: Diet[] = ['vegan', 'vegetarian', 'none']

export function registerSettings(api: ValleyPluginApi, t: (key: string) => string) {
  const h = api.React.createElement
  const { useSettings } = createKit(api)

  function Settings() {
    const { Section, Row, Toggle, SelectField, Segmented } = api.ui.settings
    const state = useSettings(() => {
      const settings = api.settings.get()
      return {
        order: tabOrderOf(settings.tabOrder),
        hidden: hiddenTabsOf(settings.hiddenTabs),
        mode: sidebarModeOf(settings),
        prices: PRICES.some(([value]) => value === settings.prices) ? String(settings.prices) : 'all',
        diet: (settings.onlyVegan === true ? 'vegan' : settings.onlyVegetarian === true ? 'vegetarian' : 'none') as Diet,
        glutenFree: settings.onlyGlutenFree === true,
        lactoseFree: settings.onlyLactoseFree === true
      }
    })
    const tabs = shownTabs(state.order, state.hidden)
    const setShown = (mode: Mode, shown: boolean) => {
      const hidden = shown ? state.hidden.filter(item => item !== mode) : [...state.hidden, mode]
      void api.settings.set('hiddenTabs', hidden)
      // The sidebar never stays on a hidden feature: it moves to the first one still shown.
      if (!shown && state.mode === mode) void api.settings.set('mode', shownTabs(state.order, hidden)[0])
    }
    const setDiet = (diet: Diet) => {
      void api.settings.set('onlyVegan', diet === 'vegan')
      void api.settings.set('onlyVegetarian', diet === 'vegetarian')
    }
    const toggle = (key: string, checked: boolean, label: string) => h(Toggle, { checked, label, onChange: (value: boolean) => void api.settings.set(key, value) })
    const fields: Record<Mode, ReturnType<typeof h>[]> = {
      menu: [
        h(Row, { key: 'prices', title: t('settings.prices.title'), description: t('settings.prices.description') },
          h(SelectField, { value: state.prices, ariaLabel: t('settings.prices.title'), onChange: (value: string) => void api.settings.set('prices', value), options: PRICES.map(([value, key]) => ({ value, label: t(key) })) })),
        h(Row, { key: 'diet', title: t('settings.diet.title'), description: t('settings.diet.description') },
          h(Segmented, { value: state.diet, ariaLabel: t('settings.diet.title'), onChange: (value: string) => setDiet(value as Diet), options: DIETS.map(diet => ({ value: diet, label: t(diet === 'none' ? 'settings.diet.none' : `filter.${diet}`) })) })),
        h(Row, { key: 'glutenFree', title: t('settings.onlyGlutenFree.title'), description: t('settings.onlyGlutenFree.description') },
          toggle('onlyGlutenFree', state.glutenFree, t('settings.onlyGlutenFree.title'))),
        h(Row, { key: 'lactoseFree', title: t('settings.onlyLactoseFree.title'), description: t('settings.onlyLactoseFree.description') },
          toggle('onlyLactoseFree', state.lactoseFree, t('settings.onlyLactoseFree.title')))
      ],
      campus: [], elink: [], polybox: [], news: []
    }
    return h(api.React.Fragment, null, SECTIONS.map(mode => {
      const shown = tabs.includes(mode)
      return h(Section, { key: mode, title: t(modeTitleKey(mode)), className: `poly-settings-${mode}` },
        h(Row, { key: 'sidebar', title: t('settings.sidebar.title'), description: t('settings.sidebar.description') },
          h(Toggle, { checked: shown, label: t('settings.sidebar.title'), disabled: shown && tabs.length === 1, onChange: (value: boolean) => setShown(mode, value) })),
        ...fields[mode])
    }))
  }

  api.registerView('poly.settings', Settings)
}
