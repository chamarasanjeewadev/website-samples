const WORDS = {
  en: {
    title: 'Nothing has been sent',
    body: (to) => `This is a sample. On the finished site this button opens WhatsApp to ${to} with this message:`,
    close: 'Close',
  },
  si: {
    title: 'කිසිම දෙයක් යැව්වේ නෑ',
    body: (to) => `මේක සාම්පලයක්. ඇත්ත වෙබ් අඩවියේදී මේ බොත්තමෙන් ${to} වෙත මේ පණිවිඩය WhatsApp එකේ ඇරෙනවා:`,
    close: 'වහන්න',
  },
}

/** Shows the WhatsApp message a finished site would open. Sends nothing. */
export function previewMessage(to, message, lang = 'en') {
  const words = WORDS[lang]
  const dialog = document.createElement('dialog')
  dialog.className = 'sample-dialog'
  dialog.lang = lang
  const make = (tag, text) => dialog.appendChild(Object.assign(document.createElement(tag), { textContent: text }))
  const title = make('h2', words.title)
  title.id = 'sample-dialog-title'
  dialog.setAttribute('aria-labelledby', title.id)
  make('p', words.body(to))
  make('pre', message)
  make('button', words.close).addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
}
