const assetFiles = import.meta.glob<string>('../../assets/**/*.{png,mp3}', {eager:true, import:'default', query:'?url'})
export const asset = (path: string) => assetFiles['../../assets/' + path] ?? ''
export const escape = (value: string | number) => String(value).replace(/[&<>"']/g, character => (
  {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]!
))
