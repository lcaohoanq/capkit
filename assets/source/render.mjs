// From the repository root run node assets/source/render.mjs with librsvg,
// ImageMagick 7, Adwaita Sans and Liberation Mono installed.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pictures } from "./art.mjs"

const logo = readFileSync('apps/extension/public/icons/capkit.svg','utf8').replace(/<svg[^>]*>|<\/svg>/g,"")

const temp = mkdtempSync(join(tmpdir(), 'capkit-art-'))
const input = join(temp, 'item.svg')
const preview = join(temp, 'item.png')
try {
  for (const dark of [false, true]) {
    for (const { id, w, svg, social } of pictures(dark, logo)) {
      const path = `assets/${id}${dark ? '-dark' : ''}`
      writeFileSync(input, svg)
      execFileSync('rsvg-convert', [
        '-w', String(w * 2), '-o', social ? path + '.png' : preview, input
      ], { stdio: 'inherit' })
      if (!social) {
        execFileSync('magick', [preview, '-quality', '94', path + '.webp'], { stdio: 'inherit' })
      }
    }
  }
} finally {
  rmSync(temp, { recursive: true })
}
