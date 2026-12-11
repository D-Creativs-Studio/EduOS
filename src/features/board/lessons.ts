// Demo lesson notes for the Teaching page and BoardOS.

export interface Slide {
  title: string
  points: string[]
  /** A question for the class; the answer shows when the teacher reveals it. */
  question?: string
  answer?: string
  /** Formulas to plot with this slide, e.g. "2x + 1". */
  graph?: string[]
  /** Points to mark on that graph, e.g. "(0, 1)". */
  marks?: string[]
  /** Suggest the drawing board for this slide. */
  sketch?: string
}

export interface QuizQuestion {
  q: string
  /** Two to four answers. */
  options: string[]
  /** Index of the right answer. */
  correct: number
  /** Seconds to answer. */
  seconds: number
}

export interface Lesson {
  id: string
  cls: string
  subject: string
  topic: string
  /** Period on today's timetable. */
  time: string
  period: number
  slides: Slide[]
  /** A quick class quiz to end the lesson. */
  quiz: QuizQuestion[]
}

export const TEACHER = 'Mr. Adeyemi'

export const LESSONS: Lesson[] = [
  {
    id: 'ss1-linear',
    cls: 'SS1 Science',
    subject: 'Mathematics',
    topic: 'Linear graphs: y = mx + c',
    time: '8:00 – 8:40',
    period: 1,
    slides: [
      {
        title: 'What is a linear graph?',
        points: [
          'A linear equation gives a straight line when we plot it.',
          'It is written as y = mx + c.',
          'm is the gradient (how steep the line is).',
          'c is the intercept (where the line cuts the y-axis).',
        ],
      },
      {
        title: 'Plotting y = 2x + 1',
        points: [
          'Make a table of values: x = −2, −1, 0, 1, 2.',
          'Work out y for each x: −3, −1, 1, 3, 5.',
          'Plot the points and join them with a ruler.',
        ],
        graph: ['2x + 1'],
        marks: ['(-2, -3)', '(-1, -1)', '(0, 1)', '(1, 3)', '(2, 5)'],
        question: 'Where does y = 2x + 1 cut the y-axis?',
        answer: 'At (0, 1), because c = 1.',
      },
      {
        title: 'Changing the gradient',
        points: [
          'A bigger m makes a steeper line.',
          'A negative m makes the line slope downwards.',
          'Lines with the same m are parallel.',
        ],
        graph: ['x', '3x', '-x'],
        question: 'Which line is steepest: y = x, y = 3x or y = −x?',
        answer: 'y = 3x. Its gradient is 3.',
      },
      {
        title: 'Class exercise',
        points: [
          'Plot y = −2x + 4 for x from −1 to 3.',
          'State the gradient and the intercept.',
          'Find where the line cuts the x-axis.',
        ],
        graph: ['-2x + 4'],
        question: 'Where does y = −2x + 4 cut the x-axis?',
        answer: 'At (2, 0): set y = 0, so 2x = 4 and x = 2.',
      },
    ],
    quiz: [
      { q: 'In y = mx + c, what does m stand for?', options: ['The gradient', 'The intercept', 'The x value', 'The area'], correct: 0, seconds: 20 },
      { q: 'Where does y = 3x + 2 cut the y-axis?', options: ['(0, 3)', '(0, 2)', '(2, 0)', '(3, 2)'], correct: 1, seconds: 20 },
      { q: 'Which line is steepest?', options: ['y = x + 5', 'y = 2x', 'y = 4x − 1', 'y = ½x'], correct: 2, seconds: 20 },
      { q: 'If x = 3, what is y in y = 2x − 1?', options: ['5', '6', '7', '4'], correct: 0, seconds: 20 },
      { q: 'A line with a negative gradient slopes…', options: ['Upwards', 'Downwards', 'Flat', 'Straight up'], correct: 1, seconds: 15 },
    ],
  },
  {
    id: 'jss2-quadratic',
    cls: 'JSS2 A',
    subject: 'Mathematics',
    topic: 'Graphs of quadratic expressions',
    time: '10:20 – 11:00',
    period: 4,
    slides: [
      {
        title: 'The shape of y = x²',
        points: [
          'Squaring a number never gives a negative answer.',
          'So the graph of y = x² is a U-shaped curve.',
          'This curve is called a parabola.',
        ],
        graph: ['x^2'],
        marks: ['(-2, 4)', '(-1, 1)', '(0, 0)', '(1, 1)', '(2, 4)'],
      },
      {
        title: 'Moving the curve',
        points: [
          'y = x² + 2 moves the curve up by 2.',
          'y = x² − 3 moves it down by 3.',
          'y = −x² turns it upside down.',
        ],
        graph: ['x^2', 'x^2 + 2', 'x^2 - 3', '-x^2'],
        question: 'What is the lowest point of y = x² − 3?',
        answer: '(0, −3)',
      },
      {
        title: 'Finding roots from the graph',
        points: [
          'The roots are where the curve cuts the x-axis.',
          'Plot y = x² − x − 6 and read off the roots.',
        ],
        graph: ['x^2 - x - 6'],
        question: 'What are the roots of x² − x − 6 = 0?',
        answer: 'x = −2 and x = 3.',
      },
    ],
    quiz: [
      { q: 'What shape is the graph of y = x²?', options: ['A straight line', 'A U-shaped curve', 'A circle', 'A zigzag'], correct: 1, seconds: 20 },
      { q: 'What is the lowest point of y = x² + 2?', options: ['(0, 0)', '(2, 0)', '(0, 2)', '(0, −2)'], correct: 2, seconds: 20 },
      { q: 'y = −x² opens…', options: ['Upwards', 'Downwards', 'To the left', 'To the right'], correct: 1, seconds: 15 },
      { q: 'What is (−3)²?', options: ['−9', '6', '9', '−6'], correct: 2, seconds: 15 },
      { q: 'The roots of a quadratic are where the curve…', options: ['Cuts the x-axis', 'Cuts the y-axis', 'Is highest', 'Stops'], correct: 0, seconds: 20 },
    ],
  },
  {
    id: 'jss3-shapes',
    cls: 'JSS3 B',
    subject: 'Mathematics',
    topic: 'Plane shapes and their properties',
    time: '12:10 – 12:50',
    period: 6,
    slides: [
      {
        title: 'Plane shapes',
        points: [
          'A plane shape is flat: it has length and breadth only.',
          'Examples: triangle, square, rectangle, circle, pentagon, hexagon.',
          'Draw each one on the board: BoardOS will neaten it.',
        ],
        sketch: 'Sketch a triangle, a square and a circle.',
      },
      {
        title: 'Triangles',
        points: [
          'A triangle has 3 sides and 3 angles.',
          'The angles of a triangle add up to 180°.',
          'Equilateral: all sides equal. Isosceles: two sides equal.',
        ],
        sketch: 'Sketch a triangle.',
        question: 'Two angles of a triangle are 50° and 60°. Find the third.',
        answer: '180° − 50° − 60° = 70°',
      },
      {
        title: 'Squares and rectangles',
        points: [
          'Both have 4 sides and 4 right angles (90°).',
          'A square has all 4 sides equal.',
          'Area of a rectangle = length × breadth.',
        ],
        question: 'A rectangle is 8 cm long and 5 cm wide. What is its area?',
        answer: '8 × 5 = 40 cm²',
      },
      {
        title: 'The circle',
        points: [
          'Every point on a circle is the same distance from the centre.',
          'That distance is the radius, r.',
          'Circumference = 2πr. Area = πr².',
        ],
        question: 'Find the area of a circle of radius 7 cm (π = 22/7).',
        answer: '22/7 × 7 × 7 = 154 cm²',
      },
    ],
    quiz: [
      { q: 'The angles in a triangle add up to…', options: ['90°', '180°', '270°', '360°'], correct: 1, seconds: 20 },
      { q: 'How many sides has a hexagon?', options: ['5', '6', '7', '8'], correct: 1, seconds: 15 },
      { q: 'A rectangle is 9 cm by 4 cm. Its area is…', options: ['13 cm²', '26 cm²', '36 cm²', '45 cm²'], correct: 2, seconds: 25 },
      { q: 'A triangle with all sides equal is…', options: ['Isosceles', 'Scalene', 'Right-angled', 'Equilateral'], correct: 3, seconds: 15 },
      { q: 'Circumference of a circle with radius 7 cm (π = 22/7)?', options: ['44 cm', '154 cm', '22 cm', '49 cm'], correct: 0, seconds: 30 },
    ],
  },
]

export function findLesson(id: string | null | undefined) {
  return LESSONS.find((l) => l.id === id) ?? null
}

/** Today's timetable for the demo teacher. */
export const TIMETABLE: { period: number; time: string; cls: string; subject: string; lessonId?: string; note?: string }[] = [
  { period: 1, time: '8:00 – 8:40', cls: 'SS1 Science', subject: 'Mathematics', lessonId: 'ss1-linear' },
  { period: 2, time: '8:40 – 9:20', cls: '', subject: 'Free period', note: 'Marking' },
  { period: 3, time: '9:20 – 10:00', cls: 'SS1 Arts', subject: 'Mathematics', note: 'Revision: indices' },
  { period: 4, time: '10:20 – 11:00', cls: 'JSS2 A', subject: 'Mathematics', lessonId: 'jss2-quadratic' },
  { period: 5, time: '11:00 – 11:40', cls: '', subject: 'Short break' },
  { period: 6, time: '12:10 – 12:50', cls: 'JSS3 B', subject: 'Mathematics', lessonId: 'jss3-shapes' },
]
