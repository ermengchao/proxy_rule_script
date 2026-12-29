// Keep the public origin and Surge options from the template. Never trust Host.
const header = /^\uFEFF?#!MANAGED-CONFIG[ \t]+(https:\/\/[a-z0-9.-]+(?::\d+)?)\/?\{\{BACKEND_PATH\}\}\/api\/file\/[^ \t\r\n]+([^\r\n]*)(\r?\n|$)/i

function managedUrl(origin) {
  const name = $file.name
  const file = encodeURIComponent(name)
  const req = $options?._req

  // Sync has no HTTP request. The stable raw URL exists only after the first upload.
  if (!req) {
    if ($options && Object.hasOwn($options, '_req')) return
    const tasks = ($substore.read('artifacts') || []).filter(item =>
      item.type === 'file' && item.source === name && item.upload !== false)
    const task = tasks.find(item => item.name === name + '.conf') ||
      (tasks.length === 1 ? tasks[0] : undefined)
    if (task?.url && /^https:\/\/gist\.githubusercontent\.com\/[\w-]+\/[a-f0-9]+\/raw\/[\w.-]+$/i.test(task.url)
      && task.url.endsWith('/' + task.name)) return task.url
    return
  }

  if (req.params?.name !== name) return
  if (req.path === '/share/file/' + file) {
    const token = req.query?.token
    if (typeof token === 'string' && token) {
      return origin + req.path + '?token=' + encodeURIComponent(token)
    }
    return
  }

  const prefix = process.env.SUB_STORE_FRONTEND_BACKEND_PATH?.replace(/\/+$/, '')
  if (prefix == null || (prefix && !/^\/[^?#\s]+$/.test(prefix))) return
  const route = '/api/file/' + file
  const fullPath = prefix + route
  if (req.path === route || req.path === fullPath) return origin + fullPath
}

if (header.test($content)) {
  $content = $content.replace(header, (_, origin, flags, newline) => {
    const url = managedUrl(origin)
    return url ? '#!MANAGED-CONFIG ' + url + flags + newline : ''
  })
}
if ($content.includes('{{BACKEND_PATH}}')) {
  throw new Error('Unexpected {{BACKEND_PATH}} outside the managed profile URL.')
}
