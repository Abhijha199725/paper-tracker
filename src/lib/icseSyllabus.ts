import type { DifficultyLevel, SubjectCategory } from '../types';

export interface SeedChapter {
  name: string;
  topics: string[];
  difficulty: DifficultyLevel;
}

export interface SeedSubject {
  name: string;
  category: SubjectCategory;
  chapters: SeedChapter[];
}

/**
 * Standard CISCE ICSE Class 10 subject catalog.
 * Note: Schools may teach slightly different editions or prescribe specific texts
 * (e.g., Shakespeare's Julius Caesar & Treasure Chest for recent years).
 * Students should verify against their school's official CISCE syllabus PDF or upload it
 * inside My Syllabus for exact exam-year alignment.
 */
export const ICSE_SUBJECT_CATALOG: SeedSubject[] = [
  {
    name: 'English Language',
    category: 'core',
    chapters: [
      { name: 'Composition & Essay Writing', topics: ['Narrative', 'Descriptive', 'Argumentative', 'Picture Composition'], difficulty: 'Medium' },
      { name: 'Letter Writing', topics: ['Formal Letters', 'Informal Letters', 'Format & Tone'], difficulty: 'Easy' },
      { name: 'Notice and Email Writing', topics: ['Notice Format', 'Email Format', 'Word Economy'], difficulty: 'Easy' },
      { name: 'Comprehension & Summary Writing', topics: ['Unseen Passage', 'Vocabulary in Context', '50-word Grid Summary'], difficulty: 'Medium' },
      { name: 'Functional Grammar', topics: ['Tenses & Verbs', 'Prepositions', 'Synthesis of Sentences', 'Transformation of Sentences'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'English Literature',
    category: 'core',
    chapters: [
      { name: 'Drama (Prescribed Play)', topics: ['Acts & Scenes', 'Character Analysis', 'Key Speeches & Themes'], difficulty: 'Hard' },
      { name: 'Prose (Short Stories)', topics: ['Plot Summary', 'Character Traits', 'Themes & Literary Devices'], difficulty: 'Medium' },
      { name: 'Poetry (Prescribed Poems)', topics: ['Central Idea', 'Imagery & Figures of Speech', 'Stanza Analysis'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'Mathematics',
    category: 'core',
    chapters: [
      { name: 'GST & Banking', topics: ['Goods & Services Tax', 'Recurring Deposit Accounts'], difficulty: 'Easy' },
      { name: 'Shares and Dividends', topics: ['Nominal & Market Value', 'Dividend Calculation', 'Rate of Return'], difficulty: 'Medium' },
      { name: 'Linear Inequations', topics: ['Solving Inequations', 'Number Line Representation'], difficulty: 'Easy' },
      { name: 'Quadratic Equations', topics: ['Factorisation', 'Quadratic Formula', 'Nature of Roots', 'Word Problems'], difficulty: 'Medium' },
      { name: 'Ratio and Proportion', topics: ['Componendo & Dividendo', 'Continued Proportion'], difficulty: 'Medium' },
      { name: 'Factorisation of Polynomials', topics: ['Remainder Theorem', 'Factor Theorem'], difficulty: 'Easy' },
      { name: 'Matrices', topics: ['Order & Types', 'Addition & Multiplication', 'Identity Matrix'], difficulty: 'Easy' },
      { name: 'Arithmetic & Geometric Progression', topics: ['General Term', 'Sum of n Terms', 'Applications'], difficulty: 'Medium' },
      { name: 'Coordinate Geometry', topics: ['Reflection', 'Section & Midpoint Formula', 'Equation of a Line'], difficulty: 'Medium' },
      { name: 'Similarity & Loci', topics: ['Similar Triangles', 'Basic Proportionality', 'Maps & Models'], difficulty: 'Hard' },
      { name: 'Circles & Tangents', topics: ['Angle Properties', 'Cyclic Quadrilaterals', 'Tangent Properties'], difficulty: 'Hard' },
      { name: 'Constructions', topics: ['Tangents to a Circle', 'Circumcircle & Incircle'], difficulty: 'Medium' },
      { name: 'Mensuration', topics: ['Cylinder', 'Cone', 'Sphere', 'Combined Solids'], difficulty: 'Medium' },
      { name: 'Trigonometry', topics: ['Trigonometric Identities', 'Heights and Distances'], difficulty: 'Hard' },
      { name: 'Statistics', topics: ['Mean (Direct, Short-cut, Step-deviation)', 'Median & Ogive', 'Mode & Histogram'], difficulty: 'Medium' },
      { name: 'Probability', topics: ['Sample Space', 'Classical Probability', 'Coins, Dice & Cards'], difficulty: 'Easy' },
    ],
  },
  {
    name: 'Physics',
    category: 'core',
    chapters: [
      { name: 'Force, Work, Power and Energy', topics: ['Torque & Moments', 'Centre of Gravity', 'Uniform Circular Motion', 'Work-Energy Theorem', 'Conservation of Energy'], difficulty: 'Medium' },
      { name: 'Machines', topics: ['Mechanical Advantage', 'Velocity Ratio', 'Efficiency', 'Pulleys'], difficulty: 'Medium' },
      { name: 'Refraction of Light', topics: ['Refraction at Plane Surfaces', 'Total Internal Reflection', 'Refraction through Lenses', 'Lens Formula & Power'], difficulty: 'Hard' },
      { name: 'Spectrum', topics: ['Dispersion of White Light', 'Electromagnetic Spectrum', 'Scattering of Light'], difficulty: 'Easy' },
      { name: 'Sound', topics: ['Echoes', 'Natural, Damped & Forced Vibrations', 'Resonance', 'Characteristics of Sound'], difficulty: 'Medium' },
      { name: 'Current Electricity', topics: ['Ohm’s Law', 'Series & Parallel Circuits', 'EMF & Internal Resistance', 'Electrical Power & Energy'], difficulty: 'Hard' },
      { name: 'Household Circuits', topics: ['Live, Neutral & Earth Wires', 'Fuse & MCB', 'Earthing & Safety'], difficulty: 'Easy' },
      { name: 'Electromagnetism', topics: ['Magnetic Field due to Current', 'Electromagnet', 'DC Motor', 'Electromagnetic Induction', 'AC Generator & Transformer'], difficulty: 'Hard' },
      { name: 'Calorimetry', topics: ['Specific Heat Capacity', 'Latent Heat', 'Principle of Mixtures'], difficulty: 'Medium' },
      { name: 'Radioactivity', topics: ['Atomic Structure & Isotopes', 'Alpha, Beta, Gamma Radiations', 'Nuclear Fission & Fusion'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'Chemistry',
    category: 'core',
    chapters: [
      { name: 'Periodic Properties and Variations', topics: ['Modern Periodic Table', 'Atomic Size', 'Ionisation Potential', 'Electron Affinity', 'Electronegativity'], difficulty: 'Easy' },
      { name: 'Chemical Bonding', topics: ['Electrovalent Bonding', 'Covalent Bonding', 'Coordinate Bonding'], difficulty: 'Medium' },
      { name: 'Acids, Bases and Salts', topics: ['Properties & Reactions', 'pH Scale', 'Preparation of Salts'], difficulty: 'Medium' },
      { name: 'Analytical Chemistry', topics: ['Action of NaOH and NH4OH on Metallic Salts', 'Amphoteric Hydroxides'], difficulty: 'Medium' },
      { name: 'Mole Concept and Stoichiometry', topics: ['Gay-Lussac’s Law', 'Avogadro’s Law', 'Empirical & Molecular Formula', 'Vapour Density'], difficulty: 'Hard' },
      { name: 'Electrolysis', topics: ['Strong & Weak Electrolytes', 'Electrolysis Examples', 'Electroplating & Refining'], difficulty: 'Medium' },
      { name: 'Metallurgy', topics: ['Extraction of Metals', 'Ore Dressing', 'Hall-Heroult Process', 'Alloys'], difficulty: 'Medium' },
      { name: 'Study of Compounds', topics: ['Hydrogen Chloride', 'Ammonia', 'Nitric Acid', 'Sulphuric Acid'], difficulty: 'Hard' },
      { name: 'Organic Chemistry', topics: ['Homologous Series', 'IUPAC Nomenclature', 'Isomerism', 'Alkanes, Alkenes, Alkynes', 'Alcohols & Carboxylic Acids'], difficulty: 'Hard' },
    ],
  },
  {
    name: 'Biology',
    category: 'core',
    chapters: [
      { name: 'Cell Cycle and Cell Division', topics: ['Mitosis', 'Meiosis', 'Structure of Chromosomes'], difficulty: 'Medium' },
      { name: 'Genetics', topics: ['Mendel’s Laws', 'Monohybrid & Dihybrid Cross', 'Sex Determination', 'Mutations'], difficulty: 'Hard' },
      { name: 'Absorption by Roots & Transpiration', topics: ['Osmosis & Diffusion', 'Turgidity & Plasmolysis', 'Stomatal Transpiration', 'Potometer'], difficulty: 'Medium' },
      { name: 'Photosynthesis', topics: ['Light & Dark Reactions', 'Chloroplast Structure', 'Experiments on Photosynthesis'], difficulty: 'Medium' },
      { name: 'Chemical Coordination in Plants', topics: ['Auxins, Gibberellins, Cytokinins', 'Tropic Movements'], difficulty: 'Easy' },
      { name: 'Circulatory System', topics: ['Structure of Heart', 'Cardiac Cycle', 'Blood Vessels', 'Blood Groups'], difficulty: 'Medium' },
      { name: 'Excretory System', topics: ['Structure of Nephron', 'Urine Formation', 'Ultrafiltration'], difficulty: 'Medium' },
      { name: 'Nervous System & Sense Organs', topics: ['Neuron & Synapse', 'Brain & Spinal Cord', 'Reflex Arc', 'Eye & Ear'], difficulty: 'Hard' },
      { name: 'Endocrine System', topics: ['Adrenal, Pancreas, Thyroid, Pituitary', 'Feedback Mechanism'], difficulty: 'Medium' },
      { name: 'Reproductive System', topics: ['Male & Female Reproductive Organs', 'Menstrual Cycle', 'Fertilisation & Placenta'], difficulty: 'Medium' },
      { name: 'Population, Human Evolution & Pollution', topics: ['Population Control', 'Stages of Evolution', 'Types & Control of Pollution'], difficulty: 'Easy' },
    ],
  },
  {
    name: 'History and Civics',
    category: 'core',
    chapters: [
      { name: 'The Union Legislature (Civics)', topics: ['Lok Sabha', 'Rajya Sabha', 'Parliamentary Procedures & Powers'], difficulty: 'Medium' },
      { name: 'The Union Executive (Civics)', topics: ['President & Vice-President', 'Prime Minister & Council of Ministers'], difficulty: 'Medium' },
      { name: 'The Judiciary (Civics)', topics: ['Supreme Court', 'High Courts', 'Subordinate Courts & Lok Adalats'], difficulty: 'Medium' },
      { name: 'The First War of Independence (1857)', topics: ['Causes', 'Consequences', 'Administrative Changes'], difficulty: 'Easy' },
      { name: 'Growth of Nationalism & Indian National Movement', topics: ['Early Nationalists', 'Assertive Nationalists', 'Partition of Bengal', 'Muslim League'], difficulty: 'Medium' },
      { name: 'Mass Phase of the National Movement', topics: ['Non-Cooperation', 'Civil Disobedience', 'Quit India Movement', 'INA & Partition'], difficulty: 'Hard' },
      { name: 'The Contemporary World', topics: ['First World War', 'Rise of Dictatorships', 'Second World War', 'United Nations & NAM'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'Geography',
    category: 'core',
    chapters: [
      { name: 'Interpretation of Topographical Maps', topics: ['Grid References', 'Contour Features', 'Drainage & Settlement Patterns', 'Scale & Distance'], difficulty: 'Hard' },
      { name: 'Map Work of India', topics: ['Mountains & Peaks', 'Rivers & Water Bodies', 'Soil Types', 'Minerals & Cities'], difficulty: 'Medium' },
      { name: 'Climate of India', topics: ['Monsoon Mechanism', 'Seasons', 'Distribution of Rainfall'], difficulty: 'Medium' },
      { name: 'Soil Resources & Natural Vegetation', topics: ['Alluvial, Black, Red, Laterite Soils', 'Soil Conservation', 'Forest Types'], difficulty: 'Easy' },
      { name: 'Water Resources', topics: ['Sources of Irrigation', 'Rainwater Harvesting'], difficulty: 'Easy' },
      { name: 'Mineral & Energy Resources', topics: ['Iron, Manganese, Copper', 'Coal, Petroleum, Solar & Wind Energy'], difficulty: 'Medium' },
      { name: 'Agriculture in India', topics: ['Food Crops (Rice, Wheat)', 'Cash Crops (Sugarcane, Cotton, Jute, Tea, Coffee)'], difficulty: 'Medium' },
      { name: 'Manufacturing Industries', topics: ['Agro-based Industries', 'Iron & Steel', 'Electronics & Petrochemicals'], difficulty: 'Medium' },
      { name: 'Transport & Waste Management', topics: ['Road, Rail, Air & Water Transport', 'Segregation, Composting & Recycling'], difficulty: 'Easy' },
    ],
  },
  {
    name: 'Computer Applications',
    category: 'optional',
    chapters: [
      { name: 'Revision of Class IX Java Concepts', topics: ['Data Types', 'Operators', 'Conditionals', 'Loops'], difficulty: 'Easy' },
      { name: 'Class as the Basis of All Computation', topics: ['Objects & Classes', 'Encapsulation', 'Constructors'], difficulty: 'Medium' },
      { name: 'User-Defined Methods', topics: ['Method Syntax', 'Call by Value/Reference', 'Method Overloading'], difficulty: 'Medium' },
      { name: 'Library Classes', topics: ['Wrapper Classes', 'Autoboxing', 'Character Functions'], difficulty: 'Easy' },
      { name: 'Arrays (1D)', topics: ['Linear & Binary Search', 'Bubble & Selection Sort', 'Array Traversal'], difficulty: 'Hard' },
      { name: 'String Handling', topics: ['String Methods', 'Palindrome & Character Logic', 'Parsing'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'Commercial Applications',
    category: 'optional',
    chapters: [
      { name: 'Markets and Marketing', topics: ['Types of Markets', 'Marketing Mix (4Ps)', 'Product Life Cycle'], difficulty: 'Easy' },
      { name: 'Finance and Accounting', topics: ['Capital & Revenue Expenditure', 'Final Accounts', 'Costs & Budgeting'], difficulty: 'Medium' },
      { name: 'Human Resources', topics: ['Recruitment', 'Selection', 'Training'], difficulty: 'Easy' },
      { name: 'Public Relations & Banking', topics: ['PR Tools', 'Central Bank Functions', 'Commercial Banks'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'Economic Applications',
    category: 'optional',
    chapters: [
      { name: 'Demand and Supply', topics: ['Laws of Demand & Supply', 'Elasticity', 'Market Equilibrium'], difficulty: 'Medium' },
      { name: 'Factors of Production', topics: ['Land, Labour, Capital, Entrepreneur'], difficulty: 'Easy' },
      { name: 'Alternative Market Structures', topics: ['Perfect Competition', 'Monopoly', 'Monopolistic Competition'], difficulty: 'Medium' },
      { name: 'State and Economic Development', topics: ['Role of State', 'Public Sector', 'Monetary & Fiscal Policy'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'Economics',
    category: 'optional',
    chapters: [
      { name: 'The Productive Mechanism', topics: ['Factors of Production', 'Division of Labour'], difficulty: 'Easy' },
      { name: 'Theory of Demand and Supply', topics: ['Determinants', 'Elasticity', 'Curves'], difficulty: 'Medium' },
      { name: 'Market & Banking in India', topics: ['Market Types', 'Commercial & Central Bank', 'Inflation'], difficulty: 'Medium' },
      { name: 'Consumer Awareness', topics: ['Consumer Rights', 'Exploitation & Redressal'], difficulty: 'Easy' },
    ],
  },
  {
    name: 'Physical Education',
    category: 'optional',
    chapters: [
      { name: 'Human Growth and Development', topics: ['Stages of Growth', 'Factors Influencing Growth'], difficulty: 'Easy' },
      { name: 'Physical Fitness & Sports Training', topics: ['Components of Fitness', 'Training Methods'], difficulty: 'Medium' },
      { name: 'Safety in Sports & First Aid', topics: ['Common Injuries', 'PRICER Principle'], difficulty: 'Easy' },
      { name: 'Selected Team Games (Rules & Skills)', topics: ['Game Field Dimensions', 'Rules & Terminology'], difficulty: 'Medium' },
    ],
  },
  {
    name: 'Environmental Science',
    category: 'optional',
    chapters: [
      { name: 'Controlling Air & Water Pollution', topics: ['Technical & Policy Measures', 'Emission Standards'], difficulty: 'Easy' },
      { name: 'Addressing Population & Urbanisation', topics: ['Carrying Capacity', 'Sustainable Cities'], difficulty: 'Easy' },
      { name: 'Managing Soil, Land & Food', topics: ['Conservation Farming', 'Sustainable Agriculture'], difficulty: 'Medium' },
      { name: 'Biodiversity & Energy', topics: ['In-situ & Ex-situ Conservation', 'Renewable Energy'], difficulty: 'Easy' },
    ],
  },
];

export const CORE_SUBJECT_NAMES = ICSE_SUBJECT_CATALOG.filter((s) => s.category === 'core').map((s) => s.name);
export const OPTIONAL_SUBJECT_NAMES = ICSE_SUBJECT_CATALOG.filter((s) => s.category === 'optional').map((s) => s.name);
export const ALL_SUBJECT_NAMES = ICSE_SUBJECT_CATALOG.map((s) => s.name);

export function getSeedSubject(name: string): SeedSubject | undefined {
  return ICSE_SUBJECT_CATALOG.find((s) => s.name.toLowerCase() === name.toLowerCase());
}
