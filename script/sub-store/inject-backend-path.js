const backendPath = process.env.SUB_STORE_FRONTEND_BACKEND_PATH

if (!backendPath) {
  throw new Error('SUB_STORE_FRONTEND_BACKEND_PATH not exist.')
}

$content = $content.replaceAll(
  '{{BACKEND_PATH}}',
  backendPath.replace(/\/+$/, '')
)
