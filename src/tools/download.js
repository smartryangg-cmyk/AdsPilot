// Baixar arquivo gerado no navegador.
export function downloadText(filename, text, type = 'text/plain;charset=utf-8') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export const downloadJSON = (filename, obj) => downloadText(filename, JSON.stringify(obj, null, 2), 'application/json')

/** Lê um arquivo escolhido em <input type=file> como texto. */
export const readFileText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(file) })
