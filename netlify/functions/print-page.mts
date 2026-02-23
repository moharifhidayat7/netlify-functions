import type { Config, Context } from '@netlify/functions'
import chromium from 'chrome-aws-lambda'
import puppeteer from 'puppeteer-core'

const DEFAULT_TIMEOUT_MS = 30_000
const NODE_MAJOR_VERSION = Number(process.versions.node.split('.')[0])
const LAMBDA_LIB_PATH = NODE_MAJOR_VERSION >= 20 ? '/tmp/al2023/lib' : '/tmp/al2/lib'
const LAMBDA_RUNTIME = NODE_MAJOR_VERSION >= 20 ? 'nodejs20.x' : 'nodejs18.x'

function ensureChromiumRuntimeEnv() {
  if (!process.env.FONTCONFIG_PATH) {
    process.env.FONTCONFIG_PATH = '/tmp/fonts'
  }

  if (process.env.NETLIFY && !process.env.AWS_EXECUTION_ENV && !process.env.AWS_LAMBDA_JS_RUNTIME) {
    process.env.AWS_LAMBDA_JS_RUNTIME = LAMBDA_RUNTIME
  }

  if (process.env.NETLIFY_DEV && !process.env.AWS_EXECUTION_ENV && !process.env.AWS_LAMBDA_JS_RUNTIME) {
    process.env.AWS_LAMBDA_JS_RUNTIME = LAMBDA_RUNTIME
  }

  const existingLibraryPath = process.env.LD_LIBRARY_PATH
  if (!existingLibraryPath) {
    process.env.LD_LIBRARY_PATH = LAMBDA_LIB_PATH
  } else if (!existingLibraryPath.split(':').includes(LAMBDA_LIB_PATH)) {
    process.env.LD_LIBRARY_PATH = `${LAMBDA_LIB_PATH}:${existingLibraryPath}`
  }
}

function validateUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol)) {
      return null
    }
    return url
  } catch {
    return null
  }
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'GET') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET' },
    })
  }

  const urlParam = new URL(req.url).searchParams.get('url')
  if (!urlParam) {
    return new Response('Missing "url" query parameter.', { status: 400 })
  }

  const targetUrl = validateUrl(urlParam)
  if (!targetUrl) {
    return new Response('Invalid "url" query parameter.', { status: 400 })
  }

  ensureChromiumRuntimeEnv()

  const browser = await puppeteer.launch({
    args: chromium.args,
    defaultViewport: chromium.defaultViewport,
    executablePath: await chromium.executablePath,
    headless: chromium.headless,
  })

  const page = await browser.newPage()

  try {
    await page.goto(targetUrl.toString(), {
      waitUntil: 'networkidle2',
      timeout: DEFAULT_TIMEOUT_MS,
    })

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
    })

    return new Response(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="page.pdf"',
      },
    })
  } finally {
    await page.close().catch(() => null)
    await browser.close().catch(() => null)
  }
}

export const config: Config = {
  path: '/api/print',
}
