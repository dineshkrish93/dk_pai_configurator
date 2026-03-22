import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dataFilePath = path.resolve(__dirname, 'src/data/workspace.json')
const usersFilePath = path.resolve(__dirname, 'src/data/users.json')

function localWorkspacePlugin() {
  return {
    name: 'local-workspace',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url === '/api/workspace' && req.method === 'GET') {
          try {
            await fs.mkdir(path.dirname(dataFilePath), { recursive: true })
            let data;
            try {
              data = await fs.readFile(dataFilePath, 'utf-8')
            } catch (err) {
              if (err.code === 'ENOENT') {
                data = JSON.stringify({ availableWidgets: [], canvasWidgets: [], connections: [] })
                await fs.writeFile(dataFilePath, data, 'utf-8')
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
               await fs.mkdir(path.dirname(dataFilePath), { recursive: true })
               await fs.writeFile(dataFilePath, body, 'utf-8')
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
