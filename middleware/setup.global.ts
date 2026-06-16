export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/settings') return

  const { data } = await useFetch('/api/settings', { key: 'setup-check' })
  const settings = data.value as { vault_path?: string; active_campaign_id?: string } | null

  if (!settings?.vault_path || !settings?.active_campaign_id) {
    return navigateTo('/settings')
  }
})
