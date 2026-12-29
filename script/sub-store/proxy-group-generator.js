// Detect the downloader, not the upstream subscription's User-Agent.
const headers = $options?._req?.headers || {}
const ua = Object.entries(headers).find(([key]) => key.toLowerCase() === 'user-agent')?.[1] || ''
const client = /sing[- ]?box/i.test(ua) ? 'sing-box'
  : /mihomo|clash[. /_-]*meta|clash[ -]?verge|flclash|^meta$/i.test(ua) ? 'mihomo'
  : 'Surge'

// Use the same format as server-remapper.js, e.g. {abbr}-{index}-{subName}.
const format = $arguments.format || '{abbr} {index}'

// Use the region fields to identify the proxy region, ignoring regions in subscription names.
const countries = [
  ['AU', '🇦🇺', '澳大利亚', 'Australia'],
  ['CA', '🇨🇦', '加拿大', 'Canada'],
  ['HK', '🇭🇰', '香港', 'Hong Kong'],
  ['JP', '🇯🇵', '日本', 'Japan'],
  ['SG', '🇸🇬', '新加坡', 'Singapore'],
  ['KR', '🇰🇷', '韩国', 'South Korea'],
  ['TW', '🇹🇼', '台湾', 'Taiwan'],
  ['UK', '🇬🇧', '英国', 'United Kingdom'],
  ['US', '🇺🇸', '美国', 'United States'],
  ['OT', '🌐', '其他', 'Other Country'],
]

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const parts = format.trim().split(/(\{(?:abbr|flag|zh|en|index|subName|name)\})/)
const patterns = countries.map(([abbr, flag, zh, en]) => {
  const fields = { abbr, flag, zh, en }
  const pattern = parts.map((part, i) => {
    if (i % 2 === 0) return escapeRegex(part)
    const key = part.slice(1, -1)
    if (key === 'index') return '[0-9]{2,}'
    if (key === 'subName' || key === 'name') return '.*?'
    return escapeRegex(fields[key])
  }).join('')
  return [abbr, new RegExp('^' + pattern + '$')]
})

function getRegion(name) {
  // Use OT for missing or ambiguous regions.
  const matches = patterns.filter(([, pattern]) => pattern.test(name))
  return matches.length === 1 ? matches[0][0] : 'OT'
}

// Group only nodes that survived conversion to the target format.
const proxies = await produceArtifact({
  type: 'collection',
  name: 'proxies',
  platform: client,
  ...(client === 'mihomo' ? {
    produceType: 'internal',
    produceOpts: { 'delete-underscore-fields': true },
  } : {}),
})

const sing = client === 'sing-box' ? JSON.parse(proxies) : null
function getNames() {
  if (sing) {
    // ShadowTLS transport helpers are not standalone choices.
    const helpers = new Set(sing.outbounds.map(o => o.detour))
    return [...sing.outbounds, ...(sing.endpoints || [])]
      .filter(o => !(o.type === 'shadowtls' && helpers.has(o.tag)))
      .map(o => o.tag)
  }
  if (client === 'mihomo') return proxies.map(p => p.name)
  return proxies.split(/\r?\n/).map(line =>
    line.match(/^([^#;\[\s][^=]*?)\s*=/)?.[1].trim()
  ).filter(Boolean)
}

const regions = new Map()
for (const name of getNames()) {
  if (!name) throw new Error('Missing node name')
  const region = getRegion(name)

  if (!regions.has(region)) {
    regions.set(region, [])
  }

  regions.get(region).push(name)
}

if (!regions.size) {
  throw new Error('No proxies available.')
}

// Format country groups independently of proxy names, e.g. countryFormat={flag} {en}.
const countryFormat = $arguments.countryFormat || '{en}'
const countryNames = new Map(countries.map(([abbr, flag, zh, en]) => {
  const fields = { abbr, flag, zh, en }
  const name = countryFormat.replace(/\{(abbr|flag|zh|en)\}/g, (_, key) => fields[key])
  return [abbr, name.trim()]
}))

const nodes = [...regions.values()].flat()
const usedNames = new Set([
  'Direct', 'Reject', 'Proxy', 'Auto', 'AD', 'AI', 'Game', 'Media', 'Final',
  'DIRECT', 'REJECT',
])
const tags = sing ? [...sing.outbounds, ...(sing.endpoints || [])].map(o => o.tag) : nodes
for (const tag of tags) {
  if (client !== 'Surge' && usedNames.has(tag)) {
    throw new Error(`Duplicate or reserved node name: ${tag}`)
  }
  usedNames.add(tag)
}
const countryGroups = []
const choices = []

for (const [region, names] of regions) {
  const name = countryNames.get(region)
  if (!name || /[,=\r\n{}]/.test(name) || usedNames.has(name)) {
    throw new Error(`Invalid or duplicate country group name "${name}". Check countryFormat.`)
  }
  usedNames.add(name)
  choices.push(name)
  countryGroups.push({ name, names })
}

// The other formats use native groups and a catch-all route, not Surge INI rules.
if (client === 'Surge') {
  const countriesList = choices.join(', ')
  const nodesList = nodes.join(', ')
  const services = `Proxy, Direct, ${countriesList}`
  const groups = [
    'Direct = select, DIRECT, icon-url = SF::checkmark.circle, hidden = true',
    'Reject = select, REJECT, icon-url = SF::xmark.circle, hidden = true',
    `Proxy = select, Auto, ${countriesList}, ${nodesList}, icon-url = SF::globe`,
    `Auto = smart, ${nodesList}, hidden = true, icon-url = SF::bolt.circle`,
    ...countryGroups.map(({ name, names }) =>
      `${name} = smart, ${names.join(', ')}, hidden = true, icon-url = SF::flag.circle`),
    `AD = select, Proxy, Direct, Reject, ${countriesList}, default = Reject, icon-url = SF::nosign`,
    `AI = select, ${services}, icon-url = SF::siri`,
    `Game = select, ${services}, icon-url = SF::gamecontroller.circle`,
    `Media = select, ${services}, icon-url = SF::play.circle`,
    `Final = select, ${services}, icon-url = SF::arrow.triangle.branch`,
  ]

  // Replace the template placeholders.
  $content = $content
    .replace('{{PROXIES}}', () => proxies)
    .replace('{{PROXY_GROUPS}}', () => groups.join('\n'))
} else {
  const tests = [{ name: 'Auto', names: nodes }, ...countryGroups]
  const services = ['Proxy', 'Direct', ...choices]
  const selectors = [
    { name: 'Proxy', names: ['Auto', ...choices, ...nodes] },
    ...['AI', 'Game', 'Media', 'Final'].map(name => ({ name, names: services })),
  ]
  if (sing) {
    // Modern sing-box uses route actions for rejection, not a block outbound.
    const outbounds = [
      ...selectors.map(({ name, names }) => ({ type: 'selector', tag: name, outbounds: names })),
      ...tests.map(({ name, names }) => ({ type: 'urltest', tag: name, outbounds: names })),
      { type: 'direct', tag: 'Direct' },
      ...sing.outbounds,
    ]
    $content = JSON.stringify({ ...sing, outbounds, route: { final: 'Final' } }, null, 2)
  } else {
    const groups = [
      ...selectors.map(({ name, names }) => ({ name, type: 'select', proxies: [...names] })),
      ...tests.map(({ name, names }) => ({
        name, type: 'url-test', proxies: [...names], interval: 300,
        url: 'https://www.gstatic.com/generate_204',
      })),
      { name: 'Direct', type: 'select', proxies: ['DIRECT'] },
      { name: 'Reject', type: 'select', proxies: ['REJECT'] },
      { name: 'AD', type: 'select', proxies: ['Reject', ...services] },
    ]
    $content = ProxyUtils.yaml.safeDump({ proxies, 'proxy-groups': groups, rules: ['MATCH,Final'] })
  }
}

// File previews have no HTTP request or response.
if ($options?._req) {
  // Keep shared HTTP caches from mixing different formats at the same URL.
  $options._res = $options._res || {}
  const response = $options._res.headers = $options._res.headers || {}
  response.Vary = response.Vary ? response.Vary + ', User-Agent' : 'User-Agent'
}
