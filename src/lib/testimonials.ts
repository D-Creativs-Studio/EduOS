/**
 * PLACEHOLDER QUOTES, shown on the landing page and the sign-in panel.
 * Replace them with real, approved quotes from pilot schools before launch:
 * every quote must come from a real person who agreed to be quoted.
 */
export interface Testimonial {
  quote: string
  /** The person's name, or their role until real names are approved. */
  name: string
  school: string
}

export const TESTIMONIALS: Testimonial[] = [
  {
    quote:
      'Fee reminders used to take my bursar two days every month. Now they go out on their own and parents pay sooner.',
    name: 'Proprietor',
    school: 'Private secondary school · Aba',
  },
  {
    quote:
      'Results come to me already approved by the HOD. I sign off on my phone and parents have their report cards the same evening.',
    name: 'Principal',
    school: 'Private secondary school · Umuahia',
  },
  {
    quote:
      'I take the register in under a minute and I never have to look for the attendance book again.',
    name: 'Form teacher',
    school: 'Private primary school · Aba',
  },
  {
    quote:
      'I can see who has paid and who is owing by class without opening a single spreadsheet.',
    name: 'Bursar',
    school: 'Private secondary school · Aba',
  },
  {
    quote:
      'Parents now hear about absences the same evening. They call less, and they trust us more.',
    name: 'Vice principal',
    school: 'Private secondary school · Umuahia',
  },
  {
    quote:
      'Setting up took one afternoon. The staff were using it the next morning without any training.',
    name: 'School administrator',
    school: 'Private nursery and primary school · Aba',
  },
  {
    quote:
      'The audit log means I know exactly who changed a fee or a score, even when I am travelling.',
    name: 'Proprietor',
    school: 'Private secondary school · Umuahia',
  },
  {
    quote:
      'I enter scores once and the report card builds itself. Results week is no longer a nightmare.',
    name: 'Subject teacher',
    school: 'Private secondary school · Aba',
  },
  {
    quote:
      'Leave requests used to get lost on paper. Now I approve them in a tap and cover is arranged.',
    name: 'Head of department',
    school: 'Private secondary school · Umuahia',
  },
]

export const initialsOf = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
