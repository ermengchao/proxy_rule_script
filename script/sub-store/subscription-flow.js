// Run as the last Sub-Store file operator. Use #collection=proxies to select a collection by name.
// Forward usage from the first subscription without interrupting config generation on failure.
// Skip flow lookups in previews and other non-HTTP runs.
if ($options?._req) {
  try {
    const name = $arguments?.collection?.trim() || 'proxies'
    const collection = $substore.read('collections').find(c => c.name === name)
    if (collection && collection.firstSubFlow !== false && !collection.noFlow) {
      const subs = $substore.read('subs')
      const first = collection.subscriptions?.[0]
      const sub = first
        ? subs.find(s => s.name === first)
        : subs.find(s => s.tag?.some(t => collection.subscriptionTags?.includes(t)))
      const url = sub?.url?.trim().split(/\r?\n/)[0]
      if (sub?.source === 'remote' && !sub.noFlow && /^https?:\/\//i.test(url)) {
        const info = await flowUtils.getFlowHeaders(url, undefined, undefined, sub.proxy || collection.proxy)
        const value = info && flowUtils.normalizeFlowHeader(info, true)['subscription-userinfo']
        if (value && !/[\r\n]/.test(value)) {
          $options._res = $options._res || {}
          $options._res.headers = $options._res.headers || {}
          $options._res.headers['subscription-userinfo'] = value
        }
      }
    }
  } catch {
    $substore.info('Failed to fetch subscription usage. Continuing without usage information.')
  }
}
