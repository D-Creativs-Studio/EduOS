/** Rules shared by first sign-in and "Change password". */
export function passwordProblem(next: string, old?: string) {
  if (next.length < 8) return 'Use at least 8 characters.'
  if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) return 'Use both letters and numbers.'
  if (old && next === old) return 'Choose a password different from the old one.'
  return null
}
