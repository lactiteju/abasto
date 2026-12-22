/** An address on a single line: the staff textarea holds one address per line. */
export const oneLine = (address: string) =>
  address.replace(/\s*[\r\n]+\s*/g, ' ').trim()
