// Run after proxy-group-generator.js as a Sub-Store file operator.
// Match the generator's request UA, including when this operator runs separately.
const headers = $options?._req?.headers || {}
const ua = Object.entries(headers).find(([key]) => key.toLowerCase() === 'user-agent')?.[1] || ''
const client = /sing[- ]?box/i.test(ua) ? 'sing-box'
  : /mihomo|clash[. /_-]*meta|clash[ -]?verge|flclash|^meta$/i.test(ua) ? 'mihomo'
  : 'Surge'

function isDomain(server) {
  return typeof server === 'string' && server.length <= 253 && server.includes('.') &&
    !/^[\d.]+$/.test(server) &&
    server.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
}

if (client === 'mihomo') {
  const config = ProxyUtils.yaml.safeLoad($content)
  const domains = (config.proxies || []).map(p => p.server?.replace(/\.$/, '')).filter(isDomain)
  if (domains.length) {
    // Keep ordinary DNS and explicit per-node overrides intact.
    const dns = config.dns = config.dns || {}
    const key = dns['proxy-server-nameserver']?.length
      ? 'proxy-server-nameserver-policy' : 'nameserver-policy'
    const policy = dns[key] = dns[key] || {}
    for (const domain of domains) {
      if (!Object.prototype.hasOwnProperty.call(policy, domain)) policy[domain] = 'system'
    }
    $content = ProxyUtils.yaml.safeDump(config)
  }
} else if (client === 'sing-box') {
  const config = JSON.parse($content)
  const targets = [...(config.outbounds || []), ...(config.endpoints || [])].filter(o =>
    !o.detour && !o.domain_resolver && [o.server, ...(o.peers || []).map(p => p.address)]
      .some(s => isDomain(s?.replace(/\.$/, ''))))
  if (targets.length) {
    const dns = config.dns = config.dns || {}
    const servers = dns.servers = dns.servers || []
    let local = servers.find(s => s.type === 'local' && s.tag && !s.detour)
    if (!local) {
      let tag = 'proxy-system'
      while (servers.some(s => s.tag === tag)) tag += '-local'
      local = { type: 'local', tag }
      servers.push(local)
    }
    for (const target of targets) target.domain_resolver = local.tag
    $content = JSON.stringify(config, null, 2)
  }
} else {
  // Use only the servers that survived conversion to Surge's [Proxy] format.
  const eol = $content.includes('\r\n') ? '\r\n' : '\n'
  const begin = '# BEGIN Sub-Store proxy DNS'
  const end = '# END Sub-Store proxy DNS'
  const lines = $content.split(/\r?\n/)
  const start = lines.indexOf(begin)
  if (start !== -1) {
    const stop = lines.indexOf(end, start + 1)
    if (stop === -1) throw new Error('Incomplete Sub-Store proxy DNS block')
    lines.splice(start, stop - start + 1)
  }

  const servers = new Set()
  const existing = new Set()
  let section = ''
  let hostIndex = -1
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim()
    const header = line.match(/^\[([^\]]+)\]/)
    if (header) {
      section = header[1].trim().toLowerCase()
      if (section === 'host' && hostIndex === -1) hostIndex = i
      continue
    }
    if (!line || /^[#;]/.test(line)) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    if (section === 'host') existing.add(line.slice(0, eq).trim().toLowerCase())
    if (section !== 'proxy') continue

    // name = protocol, server, port, ...  (ignore IPs and section references)
    const [, address, port] = line.slice(eq + 1).split(',', 3)
    if (!address || !port || !/^\d+$/.test(port.trim())) continue
    const server = address.trim().toLowerCase().replace(/\.$/, '')
    if (isDomain(server)) servers.add(server)
  }

  const mappings = [...servers].filter(server => !existing.has(server)).sort()
    .map(server => server + ' = server:system')
  if (mappings.length) {
    if (hostIndex === -1) hostIndex = lines.push('[Host]', '') - 2
    lines.splice(hostIndex + 1, 0, begin, ...mappings, end)
  }
  $content = lines.join(eol)
}
