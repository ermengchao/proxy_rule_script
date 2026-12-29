// Run as the last Sub-Store file operator. Use #collection=proxies to select a collection by name.
// Forward usage from the first subscription without interrupting config generation on failure.
const surgeSection = /^[ \t]*\[Proxy(?: Group)?\][ \t]*$/im

function withUsagePanel(profile, header) {
  if (!surgeSection.test(profile)) return profile

  const fields = {}
  for (const part of header.split(';')) {
    const match = part.match(/^\s*(upload|download|total|expire)\s*=\s*(\d+(?:\.\d+)?)\s*$/i)
    if (match && Number.isFinite(Number(match[2]))) fields[match[1].toLowerCase()] = Number(match[2])
  }
  const { upload = 0, download, total, expire } = fields
  const lines = []
  const gib = bytes => (bytes / 1073741824).toFixed(2) + ' GiB'
  if (download != null) {
    const used = upload + download
    if (total > 0) {
      lines.push('Remaining: ' + gib(Math.max(0, total - used)))
      lines.push('Used: ' + gib(used) + ' / ' + gib(total) + ' (' + (used / total * 100).toFixed(1) + '%)')
    } else {
      lines.push('Used: ' + gib(used))
    }
  }
  if (expire > 0) {
    const date = new Date(expire * 1000)
    if (Number.isFinite(date.getTime())) {
      lines.push('Expires: ' + date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC')
    }
  }
  if (!lines.length) return profile

  const eol = profile.includes('\r\n') ? '\r\n' : '\n'
  const entry = 'SubStoreUsage = title="Subscription",content="' + lines.join('\\n') + '",style=info'
  const rows = profile.split(eol)
  const index = rows.findIndex(line => /^\s*\[Panel\]\s*$/i.test(line))
  if (index < 0) return profile + eol + '[Panel]' + eol + entry + eol
  for (let i = index + 1; i < rows.length && !/^\s*\[/.test(rows[i]); i++) {
    if (/^\s*SubStoreUsage\s*=/i.test(rows[i])) {
      rows[i] = entry
      return rows.join(eol)
    }
  }
  rows.splice(index + 1, 0, entry)
  return rows.join(eol)
}

// Gist sync has no HTTP request. Render the usage snapshot in the Surge profile itself.
const isHttp = Boolean($options?._req)
if (isHttp || surgeSection.test($content)) {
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
          if (isHttp) {
            $options._res = $options._res || {}
            $options._res.headers = $options._res.headers || {}
            $options._res.headers['subscription-userinfo'] = value
          }
          $content = withUsagePanel($content, value)
        }
      }
    }
  } catch {
    $substore.info('Failed to process subscription usage. Continuing with the current profile.')
  }
}
