import { REAL_ROSTER } from '../data/roster/index';
import { DRIVERS } from '../data/teams';
import { slug } from './phrases';

/**
 * Whose names have been recorded, and in which file each one is.
 *
 * Every driver on a grid the game can start with, everybody a career can make up, and the
 * family names most people in the world actually have, because the player types their own.
 * When a name is not here the commentators say the number of the car, and the engineer
 * finds a sentence that does not need one.
 */

/** Drivers a career invents. The same lists as in `career/Season.ts` and `career/MyTeam.ts`. */
export const NEWCOMERS: readonly string[] = (
  'Brandt Ferrante Okafor Lindholm Duarte Novikov Kaur Marchand Bergström Oyelaran Castellanos Vermeulen Ishikawa Molnár '
  + 'Rasmussen Sørheim Delacroix Ravenna Halstead Pinheiro Aaltonen Steiner Varga Quirós Whitlock '
  + 'Aleman Bracco Caruso Dahl Eichel Fontana Grimaldi Hjelm Isaksen Jourdan Kaminski Larsen Mistral Nyberg Ostrowski '
  + 'Pellegrin Quintero Roussel Sandoval Takahara Ueda Voight Wexler Yilmaz Zabala'
).split(' ');

/** Common family names, by where they are common. A name is written once, where it came first. */
const FAMILIES: Readonly<Record<string, string>> = {
  india: 'Agarwal Anand Arora Banerjee Bhalla Bharadwaj Bhat Bhatia Bhatt Bose Chakraborty Chandra Chatterjee '
    + 'Chaudhary Chauhan Chawla Chopra Das Datta Desai Deshmukh Deshpande Dhillon Dutta Gandhi Garg Ghosh Gill Goel '
    + 'Goyal Grewal Gupta Iyengar Iyer Jain Jha Joshi Kapoor Kapur Khanna Kohli Krishnan Kulkarni Kumar Malhotra '
    + 'Malik Mathur Mehra Mehta Menon Mishra Mittal Modi Mukherjee Naidu Nair Narayan Pandey Parikh Patel Patil Pawar '
    + 'Pillai Prasad Puri Rai Raj Randhawa Rao Reddy Roy Saini Saxena Sandhu Sen Sethi Shah Sharma Shetty Shukla '
    + 'Sidhu Singh Sinha Srinivasan Srivastava Subramanian Thakur Tiwari Trivedi Varma Venkatesh Verma Yadav',
  westIndia: 'Bajwa Bhavsar Chavda Dhaliwal Dholakia Doshi Ganatra Gohil Jadeja Karia Kotecha Lad Lakhani Mistry Modha Panchal '
    + 'Parmar Popat Raichura Rathod Raval Sanghvi Sekhon Sodha Sohal Solanki Tailor Tanna Thakkar Vaghela Vora Zala',
  southAsia: 'Ahmed Akhtar Ali Ansari Aziz Butt Chowdhury Fernando Hossain Hussain Iqbal Islam Khan Mahmood Perera '
    + 'Qureshi Rahman Raza Shaikh Sheikh Shrestha Siddiqui Silva Thapa',
  english: 'Adams Allen Anderson Bailey Baker Bell Bennett Black Brooks Brown Butler Campbell Carter Chapman Clark '
    + 'Clarke Collins Cook Cooper Cox Davies Davis Edwards Ellis Evans Fisher Ford Graham Grant Gray Green Griffin '
    + 'Hall Harris Harrison Henry Hill Hughes Hunter Jackson James Johnson Jones Jordan Kelly King Lee Lewis Long '
    + 'Marshall Martin Mason McDonald Miller Mitchell Moore Morgan Morris Murphy Murray Nelson OBrien Oliver Owen '
    + 'Parker Phillips Price Richards Roberts Robertson Robinson Rogers Ross Ryan Scott Shaw Smith Stevens Stewart '
    + 'Sullivan Taylor Thomas Thompson Turner Walker Walsh Ward Watson White Williams Wilson Wood Wright Young',
  spanish: 'Alvarez Castillo Castro Cruz Delgado Diaz Flores Garcia Gomez Gonzalez Gutierrez Hernandez Herrera '
    + 'Jimenez Lopez Martinez Mendoza Morales Moreno Navarro Ortiz Ramirez Ramos Reyes Rodriguez Romero Ruiz Sanchez '
    + 'Torres Vargas',
  portuguese: 'Almeida Alves Carvalho Costa Fernandes Ferreira Gomes Goncalves Lima Lopes Martins Oliveira Pereira '
    + 'Pinto Ribeiro Rodrigues Souza',
  french: 'Bernard Bonnet Dupont Durand Laurent Leroy Michel Richard Robert Rousseau Roux Simon',
  german: 'Bauer Becker Fischer Hofmann Keller Klein Koch Meyer Müller Richter Schmidt Schneider Schulz Wagner Weber '
    + 'Weiss Wolf Zimmermann',
  italian: 'Bianchi Colombo Costa Esposito Ferrari Marino Moretti Ricci Romano Rossi Russo',
  north: 'Andersen Andersson Berg Christensen DeBoer DeJong DeVries Eriksson Hansen Jansen Jensen Johansson Karlsson '
    + 'Korhonen Lindberg Nielsen Nilsson Olsen Peters Sorensen Svensson VanDijk VandenBerg',
  east: 'Dvorak Horvat Ivanov Jovanovic Kovacs Kowalski Nagy Nowak Pavlov Petrovic Popescu Popov Smirnov Sokolov '
    + 'Svoboda Szabo Toth Volkov Wojcik',
  middle: 'Abbas Abdullah Amir Aydin Cohen Demir Haddad Hassan Hosseini Ibrahim Kaya Levy Mohamed Mohammed Mustafa '
    + 'Nasser Omar Osman Ozturk Salem Yildiz',
  africa: 'Balogun Diallo Eze Mensah Mwangi Ndlovu Nkosi Okoye Osei Traore VanDerMerwe',
  eastAsia: 'Chan Chang Chen Cheng Choi Chu Fang Feng Gao Guo Han He Hu Huang Huynh Ito Jiang Kim Kobayashi Lam Li '
    + 'Liang Lim Lin Liu Lu Luo Ma Nguyen Pan Park Pham Sato Shen Song Suzuki Takahashi Tan Tang Tran Vu Wang '
    + 'Watanabe Wong Wu Xu Yamada Yamamoto Yang Yoshida Yu Zhang Zhao Zheng Zhou Zhu',
  pacific: 'Bautista DelaCruz Ramadhan Santiago Santoso Wijaya',
};

/** The way some of them are written, for a tool that has to say them. */
const WRITTEN: Readonly<Record<string, string>> = {
  OBrien: "O'Brien", DeBoer: 'de Boer', DeJong: 'de Jong', DeVries: 'de Vries', VanDijk: 'van Dijk',
  VandenBerg: 'van den Berg', VanDerMerwe: 'van der Merwe', DelaCruz: 'dela Cruz', Goncalves: 'Gonçalves',
};

const grids = {
  quick: DRIVERS.map((d) => d.lastName),
  f1: REAL_ROSTER.tiers.F1.drivers.map((d) => d.lastName),
  f2: REAL_ROSTER.tiers.F2.drivers.map((d) => d.lastName),
  f3: REAL_ROSTER.tiers.F3.drivers.map((d) => d.lastName),
  new: NEWCOMERS,
} as const;

/** Every recorded family name once: how it is written, and the file it is in. */
export const SURNAMES: ReadonlyMap<string, { name: string; pack: string }> = (() => {
  const out = new Map<string, { name: string; pack: string }>();
  const add = (name: string, pack: string): void => {
    const k = slug(name);
    if (!out.has(k)) out.set(k, { name, pack });
  };
  for (const [pack, names] of Object.entries(grids)) for (const n of names) add(n, 'names-' + pack);
  // Six files for the rest, by first letter, so one typed name does not fetch five hundred.
  for (const list of Object.values(FAMILIES)) {
    for (const n of list.split(' ')) {
      const name = WRITTEN[n] ?? n;
      add(name, 'family-' + 'abcdefghijklmnopqrstuvwxyz'.indexOf(slug(name)[0]) % 6);
    }
  }
  return out;
})();

/**
 * First names, for the engineer, who is the only one who uses them. Again the ones most
 * people have, plus everybody the player can be on a made-up grid.
 */
const FIRSTS = [
  ...DRIVERS.map((d) => d.firstName),
  ...('Alex Adam Aaron Aiden Ahmed Alan Albert Alexander Ali Amir Andre Andrew Andy Angelo Anthony Antonio Archie Arjun '
    + 'Arthur Ashley Austin Ben Benjamin Bill Billy Blake Bob Brad Brandon Brian Bruno Callum Cameron Carlos Charles Charlie '
    + 'Chris Christian Christopher Connor Craig Dan Daniel Danny Dave David Dean Dev Diego Dominic Dylan Ed Eddie Edward Eli '
    + 'Elliot Eric Ethan Evan Felix Finn Francesco Frank Fred Freddie Gabriel Gary George Giovanni Graham Greg Harry Harvey '
    + 'Hassan Henry Hugo Ian Ibrahim Isaac Jack Jackson Jacob Jake James Jamie Jason Jay Jayden Jeff Jesse Jim Jimmy Joe Joel '
    + 'John Johnny Jon Jonathan Jordan Jose Joseph Josh Joshua Juan Julian Justin Karan Kevin Kieran Krishna Kumar Kyle Lee Leo '
    + 'Lewis Liam Logan Louis Luca Lucas Luis Luke Marco Marcus Mark Martin Mason Matt Matthew Max Michael Miguel Mike Mohammed '
    + 'Nathan Neil Nick Nicholas Nikhil Noah Oliver Ollie Omar Oscar Owen Pablo Patrick Paul Pedro Peter Phil Preet Harpreet Gurpreet Manpreet Jaspreet Rahul Raj '
    + 'Ravi Ray Ricardo Richard Rob Robert Robin Rohan Rohit Ross Rupert Ryan Sam Samuel Scott Sean Sebastian Simon Stephen '
    + 'Steve Steven Stuart Tariq Theo Tim Toby Tom Tommy Tony Tyler Varun Victor Vikram Vincent Will William Yash Zach Zain '
    + 'Aisha Alice Amanda Amelia Amy Ana Andrea Angela Anita Anjali Anna Anne Ava Beth Bella Caroline Charlotte Chloe Claire '
    + 'Daisy Divya Eleanor Elena Elizabeth Ella Ellie Emily Emma Erin Eva Evie Fatima Fiona Freya Gemma Grace Hannah Harper '
    + 'Heather Helen Holly Isabella Isla Ivy Jane Jasmine Jenny Jess Jessica Jo Julia Julie Kate Katie Kavya Kelly Kim Kiran '
    + 'Laura Lauren Layla Leah Lily Linda Lisa Lola Lucy Maria Marie Mary Maya Megan Mia Mila Millie Molly Nadia Naomi Natalie '
    + 'Neha Nicole Nina Olivia Pippa Pooja Poppy Priya Rachel Rebecca Riya Rosie Ruby Ruth Sana Sara Sarah Scarlett Simran '
    + 'Sofia Sophia Sophie Stella Tara Victoria Zara Zoe').split(' '),
];

export const FIRST_NAMES: ReadonlyMap<string, string> = new Map(FIRSTS.map((n) => [slug(n), n]));

/**
 * The recording for a name somebody typed. Case, accents, hyphens and spaces are ignored,
 * and for "Garcia Lopez" or "Whitfield Jr." the part that was recorded is used.
 */
export function surnameKey(typed: string): string | null {
  const whole = slug(typed);
  if (SURNAMES.has(whole)) return whole;
  const parts = typed.trim().split(/[\s-]+/).map(slug).filter((p) => p.length > 1 && !/^(jr|sr|ii|iii)$/.test(p));
  for (const p of parts.reverse()) if (SURNAMES.has(p)) return p;
  return null;
}

export function firstNameKey(typed: string): string | null {
  const whole = slug(typed);
  if (FIRST_NAMES.has(whole)) return whole;
  const first = slug(typed.trim().split(/[\s-]+/)[0] ?? '');
  return FIRST_NAMES.has(first) ? first : null;
}
