import type { Config, Context } from '@netlify/functions'
import puppeteer from 'puppeteer'

const DEFAULT_TIMEOUT_MS = 30_000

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

  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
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
