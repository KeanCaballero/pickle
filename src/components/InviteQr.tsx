import { useEffect, useState } from 'react'

/**
 * A scannable QR code for a join link (M10). The library loads only when a
 * code is shown. Dark modules on a white box in both themes, so any phone
 * camera reads it.
 */
export function InviteQr({ url, groupName }: { url: string; groupName: string }) {
  const [svg, setSvg] = useState<{ size: number; path: string } | null>(null)

  useEffect(() => {
    let live = true
    void import('qrcode-generator').then(({ default: qrcode }) => {
      const qr = qrcode(0, 'M')
      qr.addData(url)
      qr.make()
      const n = qr.getModuleCount()
      let path = ''
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c} ${r}h1v1h-1z`
      if (live) setSvg({ size: n, path })
    })
    return () => {
      live = false
    }
  }, [url])

  const quiet = 4 // the blank margin scanners need
  return (
    <div className="inline-block rounded-2xl bg-white p-3">
      {svg ? (
        <svg role="img" aria-label={`QR code to join ${groupName}`} width="176" height="176"
          viewBox={`${-quiet} ${-quiet} ${svg.size + quiet * 2} ${svg.size + quiet * 2}`} shapeRendering="crispEdges">
          <path d={svg.path} fill="#000" />
        </svg>
      ) : (
        <div className="size-44" aria-hidden />
      )}
    </div>
  )
}
