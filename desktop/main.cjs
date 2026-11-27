const { app, BrowserWindow, Menu, dialog, session, shell } = require('electron')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { createAiMiddleware } = require('./aiMiddleware.cjs')

const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
}
let localServer
let mainWindow

function parseEnv(text) {
  const values = {}
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match) continue
    let value = match[2]
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    values[match[1]] = value
  }
  return values
}

function configDirectory() {
  if (!app.isPackaged) return ROOT
  return process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(app.getPath('exe'))
}

function loadFileConfig() {
  const directory = configDirectory()
  let values = {}
  for (const filename of ['AI配置.txt', '.env']) {
    const file = path.join(directory, filename)
    try {
      if (fs.statSync(file).isFile()) values = { ...values, ...parseEnv(fs.readFileSync(file, 'utf8')) }
    } catch {
      // Missing or unreadable optional configuration leaves rules mode available.
    }
  }
  return values
}

function serveStatic(request, response) {
  let pathname
  try {
    pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname)
  } catch {
    response.writeHead(400).end('Bad request')
    return
  }
  let file = path.resolve(DIST, `.${pathname}`)
  if (file !== DIST && !file.startsWith(`${DIST}${path.sep}`)) {
    response.writeHead(403).end('Forbidden')
    return
  }
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
    if (!fs.statSync(file).isFile()) throw new Error('Not a file')
  } catch {
    file = path.join(DIST, 'index.html')
  }
  const contentType = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
  response.statusCode = 200
  response.setHeader('Content-Type', contentType)
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
  if (request.method === 'HEAD') {
    response.end()
    return
  }
  const stream = fs.createReadStream(file)
  stream.on('error', () => {
    if (!response.headersSent) response.writeHead(404)
    response.end()
  })
  stream.pipe(response)
}

async function startLocalServer() {
  const environment = Object.fromEntries([
    'AI_BASE_URL',
    'AI_API_KEY',
    'AI_MODEL',
    'AI_UPSTREAM_TIMEOUT_MS',
    'RATE_LIMIT_PER_MINUTE',
  ].map((key) => [key, process.env[key]]).filter(([, value]) => value !== undefined))
  const aiMiddleware = createAiMiddleware(() => ({ ...loadFileConfig(), ...environment }))
  localServer = http.createServer((request, response) => {
    aiMiddleware(request, response, () => serveStatic(request, response))
  })
  await new Promise((resolve, reject) => {
    localServer.once('error', reject)
    localServer.listen(0, '127.0.0.1', resolve)
  })
  return `http://127.0.0.1:${localServer.address().port}`
}

function createWindow(origin) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 1000,
    minWidth: 720,
    minHeight: 640,
    show: false,
    backgroundColor: '#f4f8f6',
    icon: path.join(__dirname, 'icon.png'),
    title: 'ChatTrace',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  })
  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      if (new URL(url).origin !== origin) event.preventDefault()
    } catch {
      event.preventDefault()
    }
  })
  mainWindow.loadURL(`${origin}/?desktop=1`)
}

const singleInstance = app.requestSingleInstanceLock()
if (!singleInstance) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })
  app.whenReady().then(async () => {
    app.setAppUserModelId('cn.chattrace.desktop')
    Menu.setApplicationMenu(null)
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(permission === 'notifications')
    })
    const origin = await startLocalServer()
    createWindow(origin)
  }).catch((error) => {
    dialog.showErrorBox('ChatTrace 启动失败', `无法启动本机服务，请重新打开软件。\n${error.message}`)
    app.quit()
  })
}

app.on('window-all-closed', () => {
  if (localServer) localServer.close()
  app.quit()
})
