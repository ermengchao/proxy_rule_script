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

// Get the collection's proxies in Surge format.
const proxies = await produceArtifact({
  type: 'collection',
  name: 'proxies',
  platform: 'Surge',
})

// Group proxies by region.
const regions = new Map()

for (const line of proxies.split(/\r?\n/)) {
  const match = line.match(/^([^#;\[\s][^=]*?)\s*=/)
  if (!match) continue

  const name = match[1].trim()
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
  'DIRECT', 'REJECT', ...nodes,
])
const countryGroups = []
const choices = []

for (const [region, names] of regions) {
  const name = countryNames.get(region)
  if (!name || /[,=\r\n{}]/.test(name) || usedNames.has(name)) {
    throw new Error(`Invalid or duplicate country group name "${name}". Check countryFormat.`)
  }
  usedNames.add(name)
  choices.push(name)
  countryGroups.push(
    `${name} = smart, ${names.join(', ')}, hidden = true, icon-url = SF::flag.circle`
  )
}

const countriesList = choices.join(', ')
const nodesList = nodes.join(', ')
const services = `Proxy, Direct, ${countriesList}`
const groups = [
  'Direct = select, DIRECT, icon-url = SF::checkmark.circle, hidden = true',
  'Reject = select, REJECT, icon-url = SF::xmark.circle, hidden = true',
  `Proxy = select, Auto, ${countriesList}, ${nodesList}, icon-url = SF::globe`,
  `Auto = smart, ${nodesList}, hidden = true, icon-url = SF::bolt.circle`,
  ...countryGroups,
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
