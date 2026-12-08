// Entrega um arquivo gerado no navegador. Em página comum, usa um link de download.
// Dentro de um visualizador que não deixa a página baixar sozinha (prévia publicada como artifact),
// usa a função de salvar que o próprio visualizador oferece, quando ela existe.
let host = null
let asked = false
function askHost() {
  if (asked || typeof window === 'undefined' || !window.claude?.use) return
  asked = true
  window.claude.use('downloads').then((d) => { host = d || null }, () => {})
}
if (typeof window !== 'undefined') { askHost(); setTimeout(askHost, 1500) }

export function saveFile(filename, data, mime = 'application/octet-stream') {
  askHost()
  if (host) {
    const payload = typeof data === 'string' || data instanceof Blob ? data : new Blob([data], { type: mime })
    host.save({ filename, data: payload }).catch(() => {})
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }))
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
