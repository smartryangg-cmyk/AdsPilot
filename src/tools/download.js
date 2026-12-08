import { saveFile } from '../core/saveFile.js'
// Baixar arquivo gerado no navegador.
export const downloadText = (filename, text, type = 'text/plain;charset=utf-8') => saveFile(filename, text, type)
export const downloadJSON = (filename, obj) => downloadText(filename, JSON.stringify(obj, null, 2), 'application/json')

/** Lê um arquivo escolhido em <input type=file> como texto. */
export const readFileText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(file) })
