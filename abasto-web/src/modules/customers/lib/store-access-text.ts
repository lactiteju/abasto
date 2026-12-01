import { usernameProblem } from '#/modules/access/lib/username'

/** Same as `minPasswordLength` in lib/auth, which cannot be imported client-side. */
const minPasswordLength = 8

/** The credentials as the owner sends them to the customer. */
export const accessText = (username: string, password: string) =>
  `Acceso a la tienda\nUsuario: ${username}\nContraseña: ${password}`

/** Problems of the store access form, one Spanish sentence each. */
export function storeAccessProblems(
  fields: { username: string; password: string },
  needsUsername: boolean,
): Array<string> {
  const problems: Array<string> = []
  if (needsUsername) {
    const problem = usernameProblem(fields.username)
    if (problem) problems.push(problem)
  }
  if (!fields.password) {
    problems.push(
      `Escribe la contraseña (mínimo ${minPasswordLength} caracteres).`,
    )
  } else if (fields.password.length < minPasswordLength) {
    problems.push(
      `La contraseña debe tener al menos ${minPasswordLength} caracteres.`,
    )
  }
  return problems
}
