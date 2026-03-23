import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { exec } from 'child_process'
import util from 'util'
import yaml from 'yaml'

const execPromise = util.promisify(exec)

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const workspacesDir = path.resolve(__dirname, 'src/data/workspaces')
const workspacePath = (username) => path.join(workspacesDir, `${username}.json`)
const widgetsFilePath = path.resolve(__dirname, 'src/data/widgets.json')
const usersFilePath = path.resolve(__dirname, 'src/data/users.json')
const portsFilePath = path.resolve(__dirname, 'src/data/ports.json')
const deploymentsFilePath = path.resolve(__dirname, 'src/data/deployments.json')

const SIGNAL_PORT_START = 49100
const SIGNAL_PORT_END   = 49199
const WEB_PORT_START    = 8080
const WEB_PORT_END      = 8179
const STREAM_PORT_START = 47998
const STREAM_PORT_END   = 48097

async function assignPorts(username) {
  let registry = { assignments: {} }
  try {
    const data = await fs.readFile(portsFilePath, 'utf-8')
    registry = JSON.parse(data)
  } catch (_) {}

  const existing = registry.assignments[username]
  if (existing && existing.streamPort) {
    return existing
  }

  const usedSignal  = new Set(Object.values(registry.assignments).map(p => p.signalingPort))
  const usedWeb     = new Set(Object.values(registry.assignments).map(p => p.webPort))
  const usedStream  = new Set(Object.values(registry.assignments).map(p => p.streamPort).filter(Boolean))

  let signalingPort = existing ? existing.signalingPort : SIGNAL_PORT_START
  if (!existing) {
    while (usedSignal.has(signalingPort) && signalingPort <= SIGNAL_PORT_END) signalingPort++
    if (signalingPort > SIGNAL_PORT_END) throw new Error('No available signaling ports')
  }

  let webPort = existing ? existing.webPort : WEB_PORT_START
  if (!existing) {
    while (usedWeb.has(webPort) && webPort <= WEB_PORT_END) webPort++
    if (webPort > WEB_PORT_END) throw new Error('No available web ports')
  }

  let streamPort = STREAM_PORT_START
  while (usedStream.has(streamPort) && streamPort <= STREAM_PORT_END) streamPort++
  if (streamPort > STREAM_PORT_END) throw new Error('No available stream ports')

  registry.assignments[username] = { signalingPort, webPort, streamPort }
  await fs.mkdir(path.dirname(portsFilePath), { recursive: true })
  await fs.writeFile(portsFilePath, JSON.stringify(registry, null, 2), 'utf-8')
  return registry.assignments[username]
}

function localWorkspacePlugin() {
  return {
    name: 'local-workspace',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.startsWith('/api/workspace') && req.method === 'GET') {
          try {
            const urlObj = new URL(req.url, 'http://localhost')
            const username = urlObj.searchParams.get('username') || 'default'
            const filePath = workspacePath(username)
            await fs.mkdir(workspacesDir, { recursive: true })
            let data;
            try {
              data = await fs.readFile(filePath, 'utf-8')
            } catch (err) {
              if (err.code === 'ENOENT') {
                data = JSON.stringify({ availableWidgets: [], canvasWidgets: [], connections: [] })
                await fs.writeFile(filePath, data, 'utf-8')
              } else {
                throw err
              }
            }
            res.setHeader('Content-Type', 'application/json')
            res.end(data)
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: err.message }))
          }
        } else if (req.url === '/api/workspace' && req.method === 'POST') {
          let body = ''
          req.on('data', chunk => {
            body += chunk.toString()
          })
          req.on('end', async () => {
             try {
               const parsed = JSON.parse(body)
               const username = parsed.username || 'default'
               const filePath = workspacePath(username)
               await fs.mkdir(workspacesDir, { recursive: true })
               const { username: _, ...workspaceData } = parsed
               await fs.writeFile(filePath, JSON.stringify(workspaceData), 'utf-8')
               res.setHeader('Content-Type', 'application/json')
               res.end(JSON.stringify({ success: true }))
             } catch (err) {
               res.statusCode = 500
               res.end(JSON.stringify({ error: err.message }))
             }
          })
        } else if (req.url && req.url.startsWith('/api/widgets') && req.method === 'GET') {
          try {
            let data
            try {
              data = await fs.readFile(widgetsFilePath, 'utf-8')
            } catch (err) {
              if (err.code === 'ENOENT') {
                data = '[]'
                await fs.writeFile(widgetsFilePath, data, 'utf-8')
              } else throw err
            }
            res.setHeader('Content-Type', 'application/json')
            res.end(data)
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: err.message }))
          }
        } else if (req.url === '/api/widgets' && req.method === 'POST') {
          let body = ''
          req.on('data', chunk => body += chunk.toString())
          req.on('end', async () => {
            try {
              const { name } = JSON.parse(body)
              let widgets = []
              try { widgets = JSON.parse(await fs.readFile(widgetsFilePath, 'utf-8')) } catch (_) {}
              const id = `w_${Date.now()}`
              widgets.push({
                id,
                name,
                inputs:  [{ id: `in_${id}`,  name: 'Input',  dataType: 'Any' }],
                outputs: [{ id: `out_${id}`, name: 'Output', dataType: 'Any' }]
              })
              await fs.writeFile(widgetsFilePath, JSON.stringify(widgets, null, 2))
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: true, id }))
            } catch (err) {
              res.statusCode = 500
              res.end(JSON.stringify({ error: err.message }))
            }
          })
        } else if (req.url === '/api/widgets' && req.method === 'DELETE') {
          let body = ''
          req.on('data', chunk => body += chunk.toString())
          req.on('end', async () => {
            try {
              const { id } = JSON.parse(body)
              let widgets = []
              try { widgets = JSON.parse(await fs.readFile(widgetsFilePath, 'utf-8')) } catch (_) {}
              widgets = widgets.filter(w => w.id !== id)
              await fs.writeFile(widgetsFilePath, JSON.stringify(widgets, null, 2))
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: true }))
            } catch (err) {
              res.statusCode = 500
              res.end(JSON.stringify({ error: err.message }))
            }
          })
        } else if (req.url === '/api/auth/login' && req.method === 'POST') {
          let body = ''
          req.on('data', chunk => body += chunk.toString())
          req.on('end', async () => {
             try {
               const { username, password } = JSON.parse(body)
               let users = []
               try {
                 const usersData = await fs.readFile(usersFilePath, 'utf-8')
                 users = JSON.parse(usersData)
               } catch (e) {
                 users = [{ username: 'admin', password: 'admin' }]
                 await fs.mkdir(path.dirname(usersFilePath), { recursive: true })
                 await fs.writeFile(usersFilePath, JSON.stringify(users), 'utf-8')
               }
               const user = users.find(u => u.username === username && u.password === password)
               res.setHeader('Content-Type', 'application/json')
               if (user) {
                 res.end(JSON.stringify({ success: true, username: user.username }))
               } else {
                 res.statusCode = 401
                 res.end(JSON.stringify({ success: false, error: 'Invalid username or password' }))
               }
             } catch (err) {
               res.statusCode = 500
               res.end(JSON.stringify({ error: err.message }))
             }
          })
        } else if (req.url === '/api/auth/signup' && req.method === 'POST') {
          let body = ''
          req.on('data', chunk => body += chunk.toString())
          req.on('end', async () => {
             try {
               const { username, password } = JSON.parse(body)
               if (!username || !password) {
                 res.statusCode = 400
                 return res.end(JSON.stringify({ success: false, error: 'Username and password required' }))
               }
               let users = []
               try {
                 const usersData = await fs.readFile(usersFilePath, 'utf-8')
                 users = JSON.parse(usersData)
               } catch (e) {
                 users = [{ username: 'admin', password: 'admin' }]
               }
               if (users.find(u => u.username === username)) {
                 res.statusCode = 409
                 return res.end(JSON.stringify({ success: false, error: 'Username already exists' }))
               }
               users.push({ username, password })
               await fs.mkdir(path.dirname(usersFilePath), { recursive: true })
               await fs.writeFile(usersFilePath, JSON.stringify(users), 'utf-8')
               res.setHeader('Content-Type', 'application/json')
               res.end(JSON.stringify({ success: true, username }))
             } catch (err) {
               res.statusCode = 500
               res.end(JSON.stringify({ error: err.message }))
             }
          })
        } else if (req.url === '/api/deploy' && req.method === 'POST') {
          let body = ''
          req.on('data', chunk => body += chunk.toString())
          req.on('end', async () => {
             try {
               const { username, workspaceData } = JSON.parse(body)

               const { signalingPort, webPort, streamPort } = await assignPorts(username)

               let yamlContent = ''
               try {
                 const templatePath = path.resolve(__dirname, 'deployment.yaml')
                 const templateStr = await fs.readFile(templatePath, 'utf-8')
                 yamlContent = templateStr
                   .replace(/-dinesh/g, `-${username}`)
                   .replace(/__SIGNAL_PORT__/g, String(signalingPort))
                   .replace(/__WEB_PORT__/g, String(webPort))
                   .replace(/__STREAM_PORT__/g, String(streamPort))
               } catch (err) {
                 console.warn("Could not read deployment.yaml template, falling back to JSON serialization:", err.message)
                 yamlContent = yaml.stringify(workspaceData)
               }
               
               const tmpDir = path.join('/tmp', `dk-argocd-repo-${Date.now()}`)
               
               await execPromise(`git clone git@github.com:dineshkrish93/dk-argocd-repo.git ${tmpDir}`)
               
               const sourceDir = path.join(tmpDir, 'source')
               await fs.mkdir(sourceDir, { recursive: true })
               
               const filePath = path.join(sourceDir, `${username}-deployment.yaml`)
               await fs.writeFile(filePath, yamlContent, 'utf-8')
               
               await execPromise(`cd ${tmpDir} && git config user.email "deploy@pai-configurator" && git config user.name "PAI Deploy" && git add . && git diff --cached --quiet || git commit -m "Deploy ${username} manifest" && git push`)
               
               await fs.rm(tmpDir, { recursive: true, force: true })

               let deployments = {}
               try { deployments = JSON.parse(await fs.readFile(deploymentsFilePath, 'utf-8')) } catch (_) {}
               deployments[username] = true
               await fs.writeFile(deploymentsFilePath, JSON.stringify(deployments, null, 2))

               res.setHeader('Content-Type', 'application/json')
               res.end(JSON.stringify({ success: true }))
             } catch (err) {
               console.error('Deployment error:', err)
               res.statusCode = 500
               res.end(JSON.stringify({ success: false, error: err.message }))
             }
          })
        } else if (req.url === '/api/destroy' && req.method === 'POST') {
          let body = ''
          req.on('data', chunk => body += chunk.toString())
          req.on('end', async () => {
            try {
              const { username } = JSON.parse(body)
              const tmpDir = path.join('/tmp', `dk-argocd-repo-${Date.now()}`)
              await execPromise(`git clone git@github.com:dineshkrish93/dk-argocd-repo.git ${tmpDir}`)
              const filePath = path.join(tmpDir, 'source', `${username}-deployment.yaml`)
              try { await fs.rm(filePath) } catch (_) {}
              await execPromise(`cd ${tmpDir} && git config user.email "deploy@pai-configurator" && git config user.name "PAI Deploy" && git add . && git diff --cached --quiet || git commit -m "Destroy ${username} environment" && git push`)
              await fs.rm(tmpDir, { recursive: true, force: true })

              let deployments = {}
              try { deployments = JSON.parse(await fs.readFile(deploymentsFilePath, 'utf-8')) } catch (_) {}
              deployments[username] = false
              await fs.writeFile(deploymentsFilePath, JSON.stringify(deployments, null, 2))

              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ success: true }))
            } catch (err) {
              console.error('Destroy error:', err)
              res.statusCode = 500
              res.end(JSON.stringify({ success: false, error: err.message }))
            }
          })
        } else if (req.url && req.url.startsWith('/api/deployment-status') && req.method === 'GET') {
          try {
            const urlObj = new URL(req.url, 'http://localhost')
            const username = urlObj.searchParams.get('username') || 'default-user'
            const namespace = `namespace-${username}`
            const serviceName = `service-${username}-omniverse-viewer`

            // Short-circuit if deployment was destroyed
            try {
              const deployments = JSON.parse(await fs.readFile(deploymentsFilePath, 'utf-8'))
              if (username in deployments && deployments[username] === false) {
                res.setHeader('Content-Type', 'application/json')
                return res.end(JSON.stringify({ ready: false, url: null }))
              }
            } catch (_) {}

            // Check pod status
            let podReady = false
            try {
              const { stdout: podOut } = await execPromise(
                `minikube kubectl -- get pods -n ${namespace} --no-headers -o custom-columns=STATUS:.status.phase`
              )
              podReady = podOut.trim().split('\n').some(s => s.trim() === 'Running')
            } catch (_) {}

            // Get node IP
            let nodeIP = null
            try {
              const { stdout: nodeOut } = await execPromise(
                `minikube kubectl -- get nodes -o jsonpath='{.items[0].status.addresses[?(@.type=="InternalIP")].address}'`
              )
              nodeIP = nodeOut.trim().replace(/'/g, '')
            } catch (_) {}

            // Get assigned nodePort for web-viewer
            let nodePort = null
            try {
              const { stdout: portOut } = await execPromise(
                `minikube kubectl -- get svc ${serviceName} -n ${namespace} -o jsonpath='{.spec.ports[?(@.name=="web-viewer")].nodePort}'`
              )
              nodePort = portOut.trim().replace(/'/g, '')
            } catch (_) {}

            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({
              ready: podReady && !!nodeIP && !!nodePort,
              url: podReady && nodeIP && nodePort ? `http://${nodeIP}:${nodePort}` : null
            }))
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: err.message }))
          }
        } else {
          next()
        }
      })
    }
  }
}

export default defineConfig({
  plugins: [react(), localWorkspacePlugin()],
})
