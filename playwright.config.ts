import {defineConfig,devices} from '@playwright/test'
import {existsSync} from 'node:fs'
import {loadEnvFile} from 'node:process'

if (!process.env.E2E_BASE_URL && existsSync('.env.local')) loadEnvFile('.env.local')

const external=process.env.E2E_BASE_URL
export default defineConfig({
  testDir:'tests/e2e',timeout:75_000,workers:1,fullyParallel:false,
  reporter:'list',
  use:{baseURL:external||'http://localhost:3000',colorScheme:'light',trace:'retain-on-failure',
    launchOptions:process.env.PLAYWRIGHT_CHROMIUM_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_PATH,args:['--no-sandbox']}:{}},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}],
  webServer:external?undefined:{command:process.env.E2E_PRODUCTION==='true'?'npm run start':'npm run dev',url:'http://localhost:3000',reuseExistingServer:!process.env.CI,timeout:90_000},
})
