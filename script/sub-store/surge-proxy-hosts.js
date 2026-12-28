// Run after surge-proxy-group-generator.js as a Sub-Store file operator.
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
  if (server.length > 253 || !server.includes('.') || /^[\d.]+$/.test(server)) continue
  if (server.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    servers.add(server)
  }
}

const mappings = [...servers].filter(server => !existing.has(server)).sort()
  .map(server => server + ' = server:system')
if (mappings.length) {
  if (hostIndex === -1) hostIndex = lines.push('[Host]', '') - 2
  lines.splice(hostIndex + 1, 0, begin, ...mappings, end)
}
$content = lines.join(eol)
