import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const REQUIRED_ENV = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']

export default defineConfig(({ command, mode }) => {
  // Without these the site renders normally but every lead submission fails,
  // so stop a bad deploy here. Names only: never print the values.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const missing = REQUIRED_ENV.filter((name) => !env[name])
    if (missing.length) {
      throw new Error(`Missing environment variables: ${missing.join(', ')}`)
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
  }
})
