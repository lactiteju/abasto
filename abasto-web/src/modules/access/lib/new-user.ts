import { emailSchema } from '#/lib/boundary'
import { usernameProblem } from '#/modules/access/lib/username'

type NewUserFields = {
  name: string
  password: string
  /** When given, the account signs in by username and `email` is ignored. */
  username?: string
  email?: string
}

/** Every problem of the "Nuevo usuario" form, one Spanish sentence per field. */
export function newUserProblems(
  { name, username, email = '', password }: NewUserFields,
  minPasswordLength: number,
): Array<string> {
  const problems: Array<string> = []
  if (!name.trim()) problems.push('Escribe el nombre.')
  if (username !== undefined) {
    const problem = usernameProblem(username)
    if (problem) problems.push(problem)
  } else if (!emailSchema.safeParse(email.trim()).success) {
    problems.push('Escribe un correo válido.')
  }
  if (!password) {
    problems.push(
      `Escribe la contraseña inicial (mínimo ${minPasswordLength} caracteres).`,
    )
  } else if (password.length < minPasswordLength) {
    problems.push(
      `La contraseña debe tener al menos ${minPasswordLength} caracteres.`,
    )
  }
  return problems
}
