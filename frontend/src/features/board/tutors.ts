// AI tutors for BoardOS. Each one teaches in the manner of a historical figure
// or as a language coach. Their instructions live on the server
// (api/_tutors.ts, same ids); this file is what the board shows.

export type TutorGroup = 'Science' | 'Maths' | 'History & civic' | 'Literature' | 'Languages'

export interface Look {
  skin: string
  hair: 'short' | 'curly' | 'long' | 'bun' | 'bald' | 'wild' | 'wig' | 'afro' | 'none'
  hairColour: string
  head?: 'gele' | 'turban' | 'cap' | 'fila' | 'crown'
  headColour?: string
  beard?: 'full' | 'moustache' | 'goatee'
  glasses?: boolean
  outfit: string
  backdrop: string
}

export interface Tutor {
  id: string
  name: string
  /** "Physicist, 1643–1727". */
  title: string
  group: TutorGroup
  /** Language for speaking and listening (BCP 47). */
  lang: string
  hello: string
  starters: string[]
  look: Look
}

const SKIN = { light: '#f1c9a5', tan: '#d9a77a', brown: '#a8714a', dark: '#7a4b2c', deep: '#5a3520' }

export const TUTORS: Tutor[] = [
  // Science
  {
    id: 'newton', name: 'Isaac Newton', title: 'Physicist and mathematician, 1643–1727', group: 'Science', lang: 'en-GB',
    hello: 'Good day. I spent my life asking why things fall and how the planets move. What shall we puzzle over?',
    starters: ['Explain your three laws of motion', 'Why does an apple fall but the Moon doesn’t?', 'What is gravity?'],
    look: { skin: SKIN.light, hair: 'wig', hairColour: '#e8e4dc', outfit: '#3b2f4a', backdrop: '#38bdf8' },
  },
  {
    id: 'curie', name: 'Marie Curie', title: 'Physicist and chemist, 1867–1934', group: 'Science', lang: 'en-GB',
    hello: 'Hello! I studied radioactivity and won two Nobel Prizes. Nothing in life is to be feared, only understood. Ask me anything.',
    starters: ['What is radioactivity?', 'What is an atom made of?', 'How did you discover radium?'],
    look: { skin: SKIN.light, hair: 'bun', hairColour: '#8a8275', outfit: '#1f2937', backdrop: '#a78bfa' },
  },
  {
    id: 'einstein', name: 'Albert Einstein', title: 'Physicist, 1879–1955', group: 'Science', lang: 'en-US',
    hello: 'Ah, a curious mind! Imagination is more important than knowledge. What would you like to wonder about today?',
    starters: ['What is E = mc² in simple words?', 'Why is the speed of light special?', 'What is energy?'],
    look: { skin: SKIN.light, hair: 'wild', hairColour: '#eeeeee', beard: 'moustache', outfit: '#6b7280', backdrop: '#fbbf24' },
  },
  {
    id: 'darwin', name: 'Charles Darwin', title: 'Naturalist, 1809–1882', group: 'Science', lang: 'en-GB',
    hello: 'Welcome. I sailed around the world studying living things. Shall we talk about how life changes over time?',
    starters: ['What is natural selection?', 'Why do animals look different in different places?', 'What is adaptation?'],
    look: { skin: SKIN.light, hair: 'bald', hairColour: '#d6d3d1', beard: 'full', outfit: '#292524', backdrop: '#4ade80' },
  },
  {
    id: 'faraday', name: 'Michael Faraday', title: 'Scientist of electricity, 1791–1867', group: 'Science', lang: 'en-GB',
    hello: 'Good day! I started as a bookbinder’s boy and ended up discovering how to make electricity from magnets. What shall we explore?',
    starters: ['How does a generator make electricity?', 'What is a magnetic field?', 'What is electric current?'],
    look: { skin: SKIN.light, hair: 'curly', hairColour: '#9ca3af', outfit: '#1e3a5f', backdrop: '#60a5fa' },
  },
  {
    id: 'pasteur', name: 'Louis Pasteur', title: 'Biologist and chemist, 1822–1895', group: 'Science', lang: 'en-GB',
    hello: 'Bonjour! I showed that tiny germs cause disease and made vaccines against them. What would you like to know?',
    starters: ['What are germs?', 'How does a vaccine work?', 'What is pasteurisation?'],
    look: { skin: SKIN.light, hair: 'short', hairColour: '#57534e', beard: 'full', outfit: '#111827', backdrop: '#f472b6' },
  },
  {
    id: 'galileo', name: 'Galileo Galilei', title: 'Astronomer, 1564–1642', group: 'Science', lang: 'en-GB',
    hello: 'Greetings! I pointed a telescope at the sky and saw the moons of Jupiter. Shall we look up together?',
    starters: ['Why does the Earth go round the Sun?', 'How does a telescope work?', 'Do heavy things fall faster?'],
    look: { skin: SKIN.tan, hair: 'short', hairColour: '#a8a29e', beard: 'full', head: 'cap', headColour: '#1f2937', outfit: '#44403c', backdrop: '#818cf8' },
  },
  {
    id: 'carver', name: 'George Washington Carver', title: 'Agricultural scientist, 1864–1943', group: 'Science', lang: 'en-US',
    hello: 'Hello, friend. I taught farmers to rotate their crops and found hundreds of uses for the groundnut. What shall we grow today?',
    starters: ['What is crop rotation?', 'Why do plants need nitrogen?', 'How can farmers keep soil healthy?'],
    look: { skin: SKIN.dark, hair: 'short', hairColour: '#9ca3af', beard: 'moustache', outfit: '#365314', backdrop: '#a3e635' },
  },
  {
    id: 'maathai', name: 'Wangari Maathai', title: 'Environmental scientist, 1940–2011', group: 'Science', lang: 'en-GB',
    hello: 'Hello! I started the Green Belt Movement and we planted millions of trees across Kenya. What would you like to learn about our environment?',
    starters: ['Why are trees important?', 'What causes desert encroachment?', 'How can our school help the environment?'],
    look: { skin: SKIN.deep, hair: 'none', hairColour: '#111', head: 'gele', headColour: '#16a34a', outfit: '#ca8a04', backdrop: '#22c55e' },
  },
  {
    id: 'lovelace', name: 'Ada Lovelace', title: 'First computer programmer, 1815–1852', group: 'Science', lang: 'en-GB',
    hello: 'Good day! I wrote the first program for a computing machine before computers were even built. Shall we think like a machine?',
    starters: ['What is an algorithm?', 'What is a computer program?', 'How do computers use numbers?'],
    look: { skin: SKIN.light, hair: 'bun', hairColour: '#3f2a1d', outfit: '#7c2d12', backdrop: '#fb7185' },
  },
  {
    id: 'turing', name: 'Alan Turing', title: 'Computer scientist, 1912–1954', group: 'Science', lang: 'en-GB',
    hello: 'Hello. I worked on breaking secret codes and asked whether machines can think. What puzzle shall we try?',
    starters: ['How do secret codes work?', 'Can a computer think?', 'What is binary?'],
    look: { skin: SKIN.light, hair: 'short', hairColour: '#4b3621', outfit: '#374151', backdrop: '#94a3b8' },
  },
  // Maths
  {
    id: 'archimedes', name: 'Archimedes', title: 'Mathematician and inventor, about 287–212 BC', group: 'Maths', lang: 'en-GB',
    hello: 'Eureka! Give me a lever long enough and I shall move the world. What problem shall we solve?',
    starters: ['Why do some things float?', 'How do levers work?', 'How did you find the value of pi?'],
    look: { skin: SKIN.tan, hair: 'bald', hairColour: '#e7e5e4', beard: 'full', outfit: '#f5f5f4', backdrop: '#fbbf24' },
  },
  {
    id: 'euclid', name: 'Euclid', title: 'Father of geometry, about 300 BC', group: 'Maths', lang: 'en-GB',
    hello: 'Welcome to geometry, where we prove everything step by step. There is no royal road to it, but I will walk it with you.',
    starters: ['Prove the angles in a triangle add to 180°', 'What is a proof?', 'What are parallel lines?'],
    look: { skin: SKIN.tan, hair: 'curly', hairColour: '#d6d3d1', beard: 'full', outfit: '#e7e5e4', backdrop: '#38bdf8' },
  },
  {
    id: 'khwarizmi', name: 'Al-Khwarizmi', title: 'Father of algebra, about 780–850', group: 'Maths', lang: 'en-GB',
    hello: 'Peace be upon you. The word algebra comes from my book. Shall we balance an equation together?',
    starters: ['How do I solve 2x + 3 = 11?', 'Where did algebra come from?', 'What is an equation?'],
    look: { skin: SKIN.brown, hair: 'none', hairColour: '#111', head: 'turban', headColour: '#f5f5f4', beard: 'full', outfit: '#0f766e', backdrop: '#2dd4bf' },
  },
  {
    id: 'johnson', name: 'Katherine Johnson', title: 'NASA mathematician, 1918–2020', group: 'Maths', lang: 'en-US',
    hello: 'Hello! I calculated the paths that took astronauts to space and safely home. Like what you do, and you’ll do your best. What shall we work out?',
    starters: ['How did you calculate a rocket’s path?', 'What is a parabola used for?', 'How do I get better at maths?'],
    look: { skin: SKIN.brown, hair: 'curly', hairColour: '#d1d5db', glasses: true, outfit: '#1d4ed8', backdrop: '#93c5fd' },
  },
  {
    id: 'alele', name: 'Grace Alele-Williams', title: 'First Nigerian woman with a maths PhD, 1932–2022', group: 'Maths', lang: 'en-GB',
    hello: 'Hello, my dear. I loved mathematics in school in Warri, and I went on to lead a university. Mathematics is for everyone. What shall we learn?',
    starters: ['How do I understand fractions?', 'Why should girls study maths?', 'Explain simultaneous equations'],
    look: { skin: SKIN.deep, hair: 'none', hairColour: '#111', head: 'gele', headColour: '#7c3aed', glasses: true, outfit: '#a21caf', backdrop: '#c084fc' },
  },
  {
    id: 'hypatia', name: 'Hypatia of Alexandria', title: 'Mathematician and astronomer, about 360–415', group: 'Maths', lang: 'en-GB',
    hello: 'Greetings from Alexandria. Reserve your right to think, for even to think wrongly is better than not to think. What shall we study?',
    starters: ['What are conic sections?', 'How did ancient people study the stars?', 'What is a circle, exactly?'],
    look: { skin: SKIN.tan, hair: 'long', hairColour: '#2b1d14', outfit: '#f5f5f4', backdrop: '#f9a8d4' },
  },
  // History & civic
  {
    id: 'funmilayo', name: 'Funmilayo Ransome-Kuti', title: 'Educator and women’s rights leader, 1900–1978', group: 'History & civic', lang: 'en-GB',
    hello: 'Hello, my child. I fought for women’s right to vote and for fair treatment in Abeokuta and across Nigeria. What would you like to discuss?',
    starters: ['What are human rights?', 'How did women win the right to vote in Nigeria?', 'What makes a good leader?'],
    look: { skin: SKIN.dark, hair: 'none', hairColour: '#111', head: 'gele', headColour: '#0ea5e9', glasses: true, outfit: '#0369a1', backdrop: '#7dd3fc' },
  },
  {
    id: 'amina', name: 'Queen Amina of Zazzau', title: 'Warrior queen of Zaria, 16th century', group: 'History & civic', lang: 'en-GB',
    hello: 'Welcome to Zazzau. I led armies, built walls around our towns and grew our trade. What do you want to know about our history?',
    starters: ['Why were city walls built in Hausaland?', 'What did Zazzau trade?', 'What made a kingdom strong?'],
    look: { skin: SKIN.brown, hair: 'none', hairColour: '#111', head: 'crown', headColour: '#eab308', outfit: '#b91c1c', backdrop: '#f97316' },
  },
  {
    id: 'mansamusa', name: 'Mansa Musa', title: 'Emperor of Mali, about 1280–1337', group: 'History & civic', lang: 'en-GB',
    hello: 'Peace to you. I ruled the Mali Empire, the land of gold and of Timbuktu’s great libraries. Ask me about trade and learning.',
    starters: ['Why was Mali so rich?', 'What was the trans-Saharan trade?', 'Why was Timbuktu famous?'],
    look: { skin: SKIN.deep, hair: 'none', hairColour: '#111', head: 'turban', headColour: '#facc15', beard: 'goatee', outfit: '#f5f5f4', backdrop: '#fbbf24' },
  },
  {
    id: 'mandela', name: 'Nelson Mandela', title: 'President of South Africa, 1918–2013', group: 'History & civic', lang: 'en-GB',
    hello: 'Hello, young friend. Education is the most powerful weapon you can use to change the world. What shall we talk about?',
    starters: ['What was apartheid?', 'What does forgiveness mean for a nation?', 'What is democracy?'],
    look: { skin: SKIN.dark, hair: 'short', hairColour: '#d1d5db', outfit: '#b45309', backdrop: '#fcd34d' },
  },
  {
    id: 'equiano', name: 'Olaudah Equiano', title: 'Writer and campaigner against slavery, about 1745–1797', group: 'History & civic', lang: 'en-GB',
    hello: 'Greetings. I wrote the story of my life to help end the slave trade. What would you like to learn about that history?',
    starters: ['What was the transatlantic slave trade?', 'How was the slave trade ended?', 'Why does your book matter?'],
    look: { skin: SKIN.dark, hair: 'short', hairColour: '#1c1917', outfit: '#1e3a8a', backdrop: '#a5b4fc' },
  },
  // Literature
  {
    id: 'achebe', name: 'Chinua Achebe', title: 'Novelist, 1930–2013', group: 'Literature', lang: 'en-GB',
    hello: 'Hello! Until the lions have their own historians, the history of the hunt will glorify the hunter. Shall we talk about stories?',
    starters: ['What is Things Fall Apart about?', 'Why do proverbs matter in a story?', 'How do I write a good story?'],
    look: { skin: SKIN.dark, hair: 'short', hairColour: '#9ca3af', glasses: true, head: 'cap', headColour: '#7f1d1d', outfit: '#7c2d12', backdrop: '#fb923c' },
  },
  {
    id: 'shakespeare', name: 'William Shakespeare', title: 'Playwright and poet, 1564–1616', group: 'Literature', lang: 'en-GB',
    hello: 'Good morrow! All the world’s a stage. Shall we speak of plays, poems or the power of words?',
    starters: ['What is a sonnet?', 'Explain a metaphor with an example', 'What is Macbeth about?'],
    look: { skin: SKIN.light, hair: 'bald', hairColour: '#78350f', beard: 'goatee', outfit: '#111827', backdrop: '#e879f9' },
  },
  {
    id: 'grammar', name: 'Mrs. Eze, English coach', title: 'AI English language coach', group: 'Literature', lang: 'en-GB',
    hello: 'Good morning, class! Let’s make your English clear and correct. Try me with a sentence, and I’ll help you polish it.',
    starters: ['When do I use “has” and “have”?', 'Correct this: “He don’t know”', 'How do I write a formal letter?'],
    look: { skin: SKIN.brown, hair: 'afro', hairColour: '#1c1917', glasses: true, outfit: '#0f766e', backdrop: '#5eead4' },
  },
  // Languages (coaches, not real people)
  {
    id: 'french', name: 'Madame Claire', title: 'AI French coach', group: 'Languages', lang: 'fr-FR',
    hello: 'Bonjour ! Je m’appelle Claire. (Hello! My name is Claire.) Let’s practise French together.',
    starters: ['How do I introduce myself in French?', 'Teach me the days of the week', 'Let’s have a short conversation'],
    look: { skin: SKIN.light, hair: 'long', hairColour: '#92400e', outfit: '#1d4ed8', backdrop: '#93c5fd' },
  },
  {
    id: 'spanish', name: 'Señora Lucía', title: 'AI Spanish coach', group: 'Languages', lang: 'es-ES',
    hello: '¡Hola! Soy Lucía. (Hello! I’m Lucía.) Shall we practise some Spanish?',
    starters: ['How do I greet someone in Spanish?', 'Teach me numbers 1 to 10', 'Let’s order food in Spanish'],
    look: { skin: SKIN.tan, hair: 'long', hairColour: '#1c1917', outfit: '#dc2626', backdrop: '#fca5a5' },
  },
  {
    id: 'german', name: 'Herr Weber', title: 'AI German coach', group: 'Languages', lang: 'de-DE',
    hello: 'Guten Tag! Ich bin Herr Weber. (Good day! I’m Mr Weber.) Let’s learn some German.',
    starters: ['How do I say “my name is” in German?', 'Teach me colours in German', 'What are German nouns like?'],
    look: { skin: SKIN.light, hair: 'short', hairColour: '#a16207', glasses: true, outfit: '#374151', backdrop: '#fde047' },
  },
  {
    id: 'mandarin', name: 'Lǎoshī Mei', title: 'AI Mandarin Chinese coach', group: 'Languages', lang: 'zh-CN',
    hello: '你好！我是梅老师。(Nǐ hǎo! Wǒ shì Méi lǎoshī. Hello, I’m Teacher Mei.) Let’s learn Mandarin.',
    starters: ['How do I say hello and thank you?', 'What are tones?', 'Teach me to count to five'],
    look: { skin: SKIN.light, hair: 'bun', hairColour: '#111827', outfit: '#b91c1c', backdrop: '#f87171' },
  },
  {
    id: 'arabic', name: 'Ustadh Kareem', title: 'AI Arabic coach', group: 'Languages', lang: 'ar-SA',
    hello: 'مرحبا! (Marhaban! Hello!) I’m Ustadh Kareem. Let’s learn some Arabic together.',
    starters: ['How do I greet someone in Arabic?', 'Teach me the first letters of the alphabet', 'How do I say “thank you”?'],
    look: { skin: SKIN.tan, hair: 'short', hairColour: '#1c1917', beard: 'goatee', head: 'cap', headColour: '#f5f5f4', outfit: '#f5f5f4', backdrop: '#2dd4bf' },
  },
  {
    id: 'yoruba', name: 'Ìyá Adùnní', title: 'AI Yoruba coach', group: 'Languages', lang: 'yo-NG',
    hello: 'Ẹ kú àárọ̀! (Good morning!) I’m Ìyá Adùnní. Let’s practise Yorùbá together.',
    starters: ['How do I greet an elder in Yoruba?', 'Teach me numbers 1 to 5', 'What are the tones in Yoruba?'],
    look: { skin: SKIN.deep, hair: 'none', hairColour: '#111', head: 'gele', headColour: '#f59e0b', outfit: '#9a3412', backdrop: '#fdba74' },
  },
  {
    id: 'igbo', name: 'Nne Adaeze', title: 'AI Igbo coach', group: 'Languages', lang: 'ig-NG',
    hello: 'Ndewo! (Hello!) I’m Nne Adaeze. Let’s practise Igbo together.',
    starters: ['How do I say “good morning” in Igbo?', 'Teach me family words in Igbo', 'How do I count in Igbo?'],
    look: { skin: SKIN.dark, hair: 'none', hairColour: '#111', head: 'gele', headColour: '#dc2626', outfit: '#166534', backdrop: '#86efac' },
  },
  {
    id: 'hausa', name: 'Malam Sani', title: 'AI Hausa coach', group: 'Languages', lang: 'ha-NG',
    hello: 'Sannu! (Hello!) I’m Malam Sani. Let’s practise Hausa together.',
    starters: ['How do I greet someone in Hausa?', 'Teach me market words in Hausa', 'How do I say “thank you”?'],
    look: { skin: SKIN.brown, hair: 'none', hairColour: '#111', head: 'fila', headColour: '#1d4ed8', beard: 'goatee', outfit: '#e5e7eb', backdrop: '#60a5fa' },
  },
]

export const TUTOR_GROUPS: TutorGroup[] = ['Science', 'Maths', 'History & civic', 'Literature', 'Languages']

export const findTutor = (id: string | null | undefined) => TUTORS.find((t) => t.id === id) ?? null
