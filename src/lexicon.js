// Listas del español para analizar cómo hablas: conectores, registro, palabras vagas, rellenos de contenido, sinónimos...
// Todo es local y sin IA. Las listas se escriben sin tildes cuando se comparan con norm().

import { norm } from './fillers.js';

const set = (s) => new Set(s.split(/\s*,\s*|\s+/).filter(Boolean).map(norm));

// Palabras sin contenido propio (no cuentan para vocabulario, repeticiones ni coherencia).
export const STOP = set(`a al ante bajo con contra de del desde durante en entre hacia hasta mediante para por segun sin sobre tras
el la los las lo un una unos unas uno
y e o u ni que pero sino mas aunque porque pues si como cuando donde mientras entonces luego asi tambien tampoco
yo tu el ella usted nosotros nosotras vosotros ellos ellas ustedes me te se nos os le les mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro conmigo contigo
este esta esto estos estas ese esa eso esos esas aquel aquella aquello aquellos aquellas
ser es soy eres somos son era eras eramos eran fue fui fueron sido siendo sea sean seria
estar estoy estas esta estamos estan estaba estaban estuve estuvo estado estando este esten
haber he has ha hemos han habia habian hay habra hubo
tener tengo tienes tiene tenemos tienen tenia tenian tuve tuvo
ir voy vas va vamos van iba iban fue
hacer hago hace hacen hacemos hizo
poder puedo puedes puede podemos pueden podia podria
muy mas menos tan tanto tanta tantos tantas ya no si sí aqui alli ahi alla aca bien mal algo nada todo toda todos todas cada otro otra otros otras mismo misma mismos mismas
que quien quienes cual cuales cuyo cuanto cuanta cuantos cuantas
eh em mm mmm ah o sea bueno pues este tipo`);

// Raíz aproximada (para agrupar "estudio", "estudiar", "estudiando").
export function stem(w) {
  let s = norm(w);
  if (s.length <= 4) return s;
  const rules = ['amientos', 'imientos', 'amiento', 'imiento', 'aciones', 'iciones', 'uciones', 'adoras', 'adores', 'ancias', 'encias',
    'idades', 'mente', 'acion', 'icion', 'ucion', 'adora', 'ador', 'ancia', 'encia', 'idad', 'ables', 'ibles', 'able', 'ible', 'istas', 'ista',
    'ismos', 'ismo', 'ando', 'iendo', 'yendo', 'aron', 'ieron', 'abamos', 'aban', 'aba', 'ados', 'adas', 'idos', 'idas', 'ado', 'ada', 'ido', 'ida',
    'aria', 'eria', 'iria', 'aremos', 'eremos', 'iremos', 'aran', 'eran', 'iran', 'ar', 'er', 'ir', 'amos', 'emos', 'imos', 'an', 'en', 'as', 'es', 'os', 'a', 'o', 'e', 's'];
  for (const r of rules) if (s.length - r.length >= 4 && s.endsWith(r)) return s.slice(0, -r.length);
  return s;
}

// Conectores por tipo. Se buscan como frases (de más larga a más corta).
export const CONNECTORS = {
  adicion: { name: 'sumar ideas', list: ['ademas', 'tambien', 'asimismo', 'incluso', 'por otra parte', 'por otro lado', 'de igual forma', 'de igual manera', 'igualmente', 'sumado a esto', 'aparte de eso', 'no solo', 'sino tambien'] },
  contraste: { name: 'contrastar', list: ['pero', 'sin embargo', 'no obstante', 'aunque', 'en cambio', 'por el contrario', 'a pesar de', 'mientras que', 'aun asi', 'si bien', 'sino que'] },
  causa: { name: 'explicar causas', list: ['porque', 'ya que', 'puesto que', 'debido a', 'dado que', 'gracias a', 'a causa de', 'como consecuencia de'] },
  consecuencia: { name: 'sacar consecuencias', list: ['por eso', 'por lo tanto', 'asi que', 'entonces', 'en consecuencia', 'por consiguiente', 'de modo que', 'de manera que', 'de ahi que', 'por ende', 'por esta razon', 'por esa razon'] },
  orden: { name: 'ordenar', list: ['primero', 'en primer lugar', 'segundo', 'en segundo lugar', 'tercero', 'en tercer lugar', 'luego', 'despues', 'finalmente', 'por ultimo', 'para empezar', 'para comenzar', 'para terminar', 'a continuacion', 'antes que nada', 'por un lado'] },
  ejemplo: { name: 'dar ejemplos', list: ['por ejemplo', 'es decir', 'en otras palabras', 'tal como', 'un ejemplo', 'pongamos por caso', 'como cuando', 'imaginen que', 'esto significa'] },
  conclusion: { name: 'concluir', list: ['en conclusion', 'en resumen', 'en definitiva', 'para concluir', 'en sintesis', 'en pocas palabras', 'para cerrar', 'para finalizar', 'resumiendo', 'en fin'] },
  enfasis: { name: 'enfatizar', list: ['sobre todo', 'de hecho', 'en realidad', 'lo importante es', 'lo mas importante', 'cabe destacar', 'hay que destacar', 'vale la pena', 'precisamente', 'especialmente'] },
};

// Registro.
export const INFORMAL = set(`chevere bacano bacan parce parcero parcera pana man vaina vainas full chimba chido chida guay mola tio tia wey guey porfa obvio obvi cuchito cuchita
osea hartos hartas bastantito montonon buenisimo malisimo rarisimo ahorita chamba camello jartera pereza cagada berraco berraca pilo pila chicharron chino china mamera nota`);
export const INFORMAL_PHRASES = ['nada que ver', 'de una', 'que oso', 'ya fue', 'lo maximo', 'a full', 'super bien', 'super chevere', 're bien', 'lo mas de bien', 'que nota', 'que pereza', 'ni de fundas'];
export const VULGAR = set(`mierda carajo joder hijueputa hp gonorrea marica maricon huevon weon pendejo pendeja verga putas puta culo cabron chingar chingada cono coño malparido malparida`);
export const FORMAL = ['asimismo', 'no obstante', 'por consiguiente', 'cabe destacar', 'cabe resaltar', 'en virtud de', 'en consecuencia', 'con respecto a', 'en relacion con', 'en cuanto a',
  'senoras y senores', 'estimados', 'estimadas', 'distinguidos', 'agradezco', 'permitanme', 'considero que', 'es preciso', 'es menester', 'en lo que respecta', 'de acuerdo con', 'por ende', 'sin embargo', 'en conclusion', 'en sintesis', 'por lo tanto'];

// Claridad: palabras que no dicen nada concreto, intensificadores, atenuadores y disculpas.
export const VAGUE = set('cosa cosas cosita cositas algo eso esto aquello etcetera etc asunto tema varios varias demas tal chunche coso cuestion aspecto');
export const VAGUE_PHRASES = ['y asi', 'y todo eso', 'y esas cosas', 'o algo asi', 'y tal', 'ese tipo de cosas', 'el tema de', 'lo que es', 'un monton de', 'y bla bla'];
export const INTENS = set('muy super demasiado realmente totalmente absolutamente increible increiblemente sumamente extremadamente bastante tremendamente re');
export const HEDGES = ['creo que', 'pienso que', 'me parece que', 'tal vez', 'quizas', 'quiza', 'a lo mejor', 'puede que', 'puede ser', 'mas o menos', 'un poco', 'un poquito', 'de alguna manera', 'de cierta forma',
  'en cierto modo', 'no se', 'supongo', 'como que', 'no estoy seguro', 'no estoy segura', 'posiblemente', 'probablemente', 'digamos que', 'como si', 'intentare', 'voy a intentar', 'voy a tratar'];
export const APOLOGIES = ['perdon', 'perdonen', 'disculpen', 'disculpa', 'lo siento', 'no soy experto', 'no soy experta', 'no se mucho', 'espero que les guste', 'se que es aburrido', 'estoy nervioso',
  'estoy nerviosa', 'no me preparé', 'no me prepare', 'no tuve tiempo', 'voy a ser breve', 'no los voy a aburrir', 'perdon por'];

// Conexión con el público.
export const AUDIENCE = set('ustedes nosotros nosotras nos nuestro nuestra nuestros nuestras vosotros les tu ti usted');
export const INVITE = ['imaginen', 'imagina', 'piensen', 'piensa', 'miren', 'recuerden', 'les pregunto', 'cuantos de ustedes', 'alguna vez', 'que pasaria si', 'los invito', 'te invito', 'vamos a', 'hagamos', 'pensemos'];

// Apertura y cierre.
export const WEAK_OPEN = ['bueno', 'eh', 'em', 'pues', 'entonces', 'hola', 'mi tema es', 'hoy les voy a hablar', 'voy a hablar de', 'les voy a hablar', 'el tema es', 'perdon', 'ok', 'listo', 'ya'];
export const HOOKS = {
  pregunta: { name: 'una pregunta', test: (s) => /\?$/.test(s.raw) || /^¿/.test(s.raw) },
  dato: { name: 'un dato', test: (s) => /\d|por ciento|millones|mil |la mitad|uno de cada|dos de cada/.test(s.n) },
  historia: { as: 'contar una historia', name: 'una historia', test: (s) => /\b(hace (unos|un|dos|tres|cinco|diez|muchos)|cuando (yo )?tenia|recuerdo (que|cuando)|una vez|el dia que|la primera vez|habia una vez)\b/.test(s.n) },
  imagen: { name: 'una imagen para el público', test: (s) => /\b(imaginen|imagina|piensen en|cierren los ojos|alguna vez)\b/.test(s.n) },
  cita: { name: 'una cita', test: (s) => /\b(dijo|decia|como dice|segun|una frase)\b/.test(s.n) },
};
export const CLOSE_MARK = ['en conclusion', 'en resumen', 'para terminar', 'para concluir', 'para cerrar', 'para finalizar', 'en definitiva', 'en sintesis', 'por ultimo', 'finalmente', 'en fin', 'lo que quiero que se lleven', 'recuerden'];
export const CALL = ['los invito', 'te invito', 'hagamos', 'empecemos', 'empiecen', 'recuerden', 'no olviden', 'atrevanse', 'pensemos', 'tomemos', 'vamos a', 'hagan', 'intenten', 'busquen', 'apoyen', 'unanse'];
export const WEAK_CLOSE = ['eso es todo', 'y ya', 'nada mas', 'y eso', 'eso seria todo', 'ya termine', 'eso era', 'y pues eso', 'y nada', 'listo', 'chao'];

// Sinónimos para las palabras que más se repiten al hablar (raíz → alternativas).
export const SYN = {
  hacer: ['realizar', 'llevar a cabo', 'crear', 'lograr', 'elaborar'], tener: ['contar con', 'poseer', 'disponer de'], decir: ['expresar', 'afirmar', 'explicar', 'señalar', 'comentar'],
  importante: ['clave', 'fundamental', 'esencial', 'decisivo', 'valioso'], problema: ['dificultad', 'reto', 'obstáculo', 'inconveniente'], grande: ['enorme', 'amplio', 'considerable', 'notable'],
  mejor: ['más adecuado', 'superior', 'más conveniente'], ver: ['observar', 'notar', 'percibir', 'apreciar'], poner: ['colocar', 'situar', 'ubicar'], dar: ['ofrecer', 'brindar', 'aportar', 'entregar'],
  gente: ['personas', 'público', 'comunidad', 'ciudadanos'], persona: ['individuo', 'ser humano', 'alguien'], forma: ['manera', 'modo', 'método'], manera: ['forma', 'modo', 'vía'],
  siempre: ['constantemente', 'en todo momento', 'cada vez'], mucho: ['bastante', 'gran cantidad de', 'numerosos'], interesante: ['llamativo', 'atractivo', 'valioso', 'curioso'],
  bonito: ['hermoso', 'agradable', 'atractivo'], malo: ['negativo', 'perjudicial', 'dañino'], cambiar: ['transformar', 'modificar', 'renovar'], ayudar: ['apoyar', 'contribuir', 'favorecer', 'impulsar'],
  usar: ['emplear', 'utilizar', 'aprovechar', 'aplicar'], pensar: ['considerar', 'creer', 'opinar', 'reflexionar'], saber: ['conocer', 'entender', 'dominar'], mostrar: ['demostrar', 'enseñar', 'evidenciar'],
  empezar: ['comenzar', 'iniciar', 'arrancar'], terminar: ['finalizar', 'concluir', 'cerrar'], querer: ['desear', 'buscar', 'aspirar a'], necesitar: ['requerir', 'precisar'], mejorar: ['perfeccionar', 'optimizar', 'fortalecer'],
  aprender: ['adquirir', 'asimilar', 'descubrir'], trabajo: ['labor', 'tarea', 'empleo', 'esfuerzo'], idea: ['propuesta', 'concepto', 'planteamiento'], ejemplo: ['caso', 'muestra', 'ilustración'],
  parte: ['sección', 'aspecto', 'elemento'], tiempo: ['momento', 'época', 'periodo'], vida: ['existencia', 'día a día', 'trayectoria'], momento: ['instante', 'etapa', 'ocasión'],
  muy: ['sumamente', 'realmente', '(o una palabra más precisa)'], estudiar: ['aprender', 'prepararse', 'formarse'], futuro: ['porvenir', 'lo que viene', 'próximos años'],
  bueno: ['positivo', 'valioso', 'útil', 'acertado'], gustar: ['disfrutar', 'apasionar', 'interesar'], pasar: ['ocurrir', 'suceder', 'transcurrir'], llegar: ['alcanzar', 'arribar', 'conseguir'],
  hablar: ['expresar', 'comunicar', 'conversar'], buscar: ['procurar', 'perseguir', 'indagar'], lograr: ['conseguir', 'alcanzar', 'obtener'], creer: ['considerar', 'confiar', 'opinar'],
  entender: ['comprender', 'captar', 'asimilar'], seguir: ['continuar', 'persistir', 'mantener'], encontrar: ['hallar', 'descubrir', 'dar con'], sentir: ['percibir', 'experimentar', 'notar'],
  dificil: ['complejo', 'exigente', 'desafiante'], facil: ['sencillo', 'simple', 'accesible'], nuevo: ['reciente', 'novedoso', 'distinto'], mundo: ['sociedad', 'entorno', 'planeta'], social: ['colectivo', 'comunitario'],
  realmente: ['de verdad', 'en efecto', '(o quítalo)'], obviamente: ['claramente', 'sin duda'], basicamente: ['en esencia', 'en resumen'], tema: ['asunto', 'materia', 'cuestión'], cosa: ['(nombra lo que es)'],
};

// Tipos de discurso: qué se espera de cada uno.
export const TYPES = {
  general: { as: 'una charla', name: 'General', register: [35, 75], spsRange: [3.0, 4.6], wantsStructure: true, wantsAudience: false, wantsHook: false, wantsData: false, wantsClose: true },
  exposicion: { as: 'una exposición', name: 'Exposición o clase', register: [50, 90], spsRange: [2.8, 4.3], wantsStructure: true, wantsAudience: true, wantsHook: true, wantsData: true, wantsClose: true },
  entrevista: { as: 'una entrevista', name: 'Entrevista', register: [50, 85], spsRange: [3.0, 4.4], wantsStructure: true, wantsAudience: false, wantsHook: false, wantsData: true, wantsClose: false, concise: true },
  motivacional: { as: 'un discurso motivador', name: 'Discurso motivador', register: [40, 85], spsRange: [2.6, 4.2], wantsStructure: true, wantsAudience: true, wantsHook: true, wantsData: false, wantsClose: true, wantsExpressive: true, wantsStory: true },
  venta: { as: 'una presentación de proyecto', name: 'Presentar un proyecto o vender', register: [45, 85], spsRange: [3.0, 4.4], wantsStructure: true, wantsAudience: true, wantsHook: true, wantsData: true, wantsClose: true, wantsCall: true },
  debate: { as: 'un debate', name: 'Debate u opinión', register: [45, 85], spsRange: [3.0, 4.6], wantsStructure: true, wantsAudience: false, wantsHook: false, wantsData: true, wantsClose: true, wantsArguments: true },
  historia: { name: 'Contar una historia', register: [25, 75], spsRange: [2.8, 4.6], wantsStructure: false, wantsAudience: false, wantsHook: true, wantsData: false, wantsClose: true, wantsStory: true, wantsExpressive: true },
  laboral: { as: 'una conversación de trabajo', name: 'Conversación de trabajo', hidden: true, register: [40, 80], spsRange: [2.8, 4.3], wantsStructure: true, wantsAudience: false, wantsHook: false, wantsData: false, wantsClose: true },
  conversacion: { as: 'una conversación', name: 'Conversación informal', register: [10, 60], spsRange: [3.0, 5.0], wantsStructure: false, wantsAudience: false, wantsHook: false, wantsData: false, wantsClose: false },
};

// Frecuencia de las palabras en español (subtítulos de películas, lista de Hermit Dave). Se carga una vez.
let FREQ = null;
export const setFreq = (txt) => { FREQ = new Map(); txt.split(/\n/).forEach((w, i) => { if (w && !FREQ.has(w)) FREQ.set(w, i + 1); }); return FREQ; };
export const freqRank = (w) => (FREQ ? FREQ.get(w.toLowerCase()) || 99999 : null);
export const hasFreq = () => !!FREQ;
export async function loadFreq() {
  if (FREQ) return FREQ;
  try { const r = await fetch(new URL('data/frecuencias.txt', location.href)); if (r.ok) setFreq(await r.text()); } catch (e) { void e; }
  return FREQ;
}

// Errores frecuentes al hablar en español: [lo que se dijo (normalizado), cómo se dice bien, por qué]. Se buscan como frases.
export const GRAMMAR = [
  ['pienso de que', 'pienso que', 'Sobra el «de» (dequeísmo).'], ['creo de que', 'creo que', 'Sobra el «de» (dequeísmo).'], ['opino de que', 'opino que', 'Sobra el «de» (dequeísmo).'],
  ['considero de que', 'considero que', 'Sobra el «de» (dequeísmo).'], ['me dijo de que', 'me dijo que', 'Sobra el «de» (dequeísmo).'], ['dijo de que', 'dijo que', 'Sobra el «de» (dequeísmo).'],
  ['supongo de que', 'supongo que', 'Sobra el «de» (dequeísmo).'], ['es seguro de que', 'es seguro que', 'Sobra el «de».'], ['resulta de que', 'resulta que', 'Sobra el «de» (dequeísmo).'],
  ['me acuerdo que', 'me acuerdo de que', 'Falta el «de» (queísmo): uno se acuerda DE algo.'], ['estoy seguro que', 'estoy seguro de que', 'Falta el «de»: uno está seguro DE algo.'],
  ['estoy segura que', 'estoy segura de que', 'Falta el «de»: uno está seguro DE algo.'], ['me di cuenta que', 'me di cuenta de que', 'Falta el «de»: uno se da cuenta DE algo.'],
  ['me alegro que', 'me alegro de que', 'Falta el «de».'], ['a pesar que', 'a pesar de que', 'Falta el «de».'], ['antes que nada', 'antes que nada', ''],
  ['haiga', 'haya', '«Haiga» no existe en el español culto: se dice «haya».'], ['habemos', 'somos / estamos', '«Habemos» suena muy informal: di «somos» o «estamos».'],
  ['hubieron', 'hubo', '«Haber» como existir va en singular: «hubo problemas».'], ['habian muchos', 'habia muchos', '«Haber» como existir va en singular: «había muchos».'], ['habian muchas', 'habia muchas', '«Haber» como existir va en singular.'],
  ['han habido', 'ha habido', '«Haber» como existir va en singular.'], ['van a haber', 'va a haber', '«Haber» como existir va en singular.'],
  ['mas mejor', 'mejor', '«Mejor» ya es comparativo: sobra el «más».'], ['mas peor', 'peor', '«Peor» ya es comparativo: sobra el «más».'],
  ['subir arriba', 'subir', 'Redundante: subir ya es hacia arriba.'], ['bajar abajo', 'bajar', 'Redundante.'], ['salir afuera', 'salir', 'Redundante.'], ['entrar adentro', 'entrar', 'Redundante.'],
  ['volver a repetir', 'repetir', 'Redundante: repetir ya es volver a hacer.'], ['lapso de tiempo', 'lapso', 'Redundante.'], ['erario publico', 'erario', 'Redundante.'], ['prever de antemano', 'prever', 'Redundante.'],
  ['en base a', 'con base en / según', 'Es más correcto «con base en» o «según».'], ['a nivel de', 'en / en cuanto a', 'Suele sobrar: «a nivel de colegio» → «en el colegio».'],
  ['dijistes', 'dijiste', 'La forma «-stes» es incorrecta: «dijiste».'], ['fuistes', 'fuiste', 'La forma «-stes» es incorrecta: «fuiste».'], ['hicistes', 'hiciste', 'La forma «-stes» es incorrecta.'], ['vistes', 'viste', 'La forma «-stes» es incorrecta.'],
  ['tuvistes', 'tuviste', 'La forma «-stes» es incorrecta.'], ['estuvistes', 'estuviste', 'La forma «-stes» es incorrecta.'], ['nadies', 'nadie', '«Nadie» no lleva s.'], ['andé', 'anduve', 'El pasado de andar es «anduve».'],
  ['andaste', 'anduviste', 'El pasado de andar es «anduviste».'], ['satisfacio', 'satisfizo', 'Se conjuga como hacer: «satisfizo».'], ['forzo', 'forzó', ''],
  ['muy muy', 'muy', 'Repetir «muy» no refuerza: busca una palabra más precisa.'], ['bastante muy', 'muy', 'Dos intensificadores juntos.'],
].filter((g) => g[2]);
// Conectores juntos que dicen lo mismo o se contradicen
export const CONN_PAIRS = [
  ['pero sin embargo', '«Pero» y «sin embargo» significan lo mismo: usa solo uno.'], ['pero no obstante', 'Usa solo uno: «pero» o «no obstante».'], ['sin embargo pero', 'Usa solo uno.'],
  ['pero aunque', 'Dos conectores de contraste juntos: usa uno.'], ['mas sin embargo', 'Usa solo «sin embargo».'], ['por eso entonces', 'Dos conectores de consecuencia juntos: usa uno.'],
  ['entonces por eso', 'Dos conectores de consecuencia juntos.'], ['entonces por lo tanto', 'Usa solo «por lo tanto».'], ['porque ya que', 'Dos conectores de causa juntos.'], ['y ademas', 'Con «además» ya no hace falta la «y».'],
  ['y tambien', 'Con «también» suele sobrar la «y».'], ['y pero', '«Y» suma, «pero» contrasta: elige uno.'], ['pero y', '«Pero» contrasta, «y» suma: elige uno.'], ['o sea es decir', 'Usa solo «es decir».'],
  ['en conclusion para terminar', 'Dos cierres juntos: usa uno.'], ['entonces asi que', 'Dos conectores de consecuencia juntos.'],
];
// Conectores que no deberían abrir lo que dices (no hay nada antes que los justifique)
export const BAD_OPENERS = ['por eso', 'por lo tanto', 'en conclusion', 'sin embargo', 'ademas', 'en consecuencia', 'por consiguiente', 'asi que', 'de ahi que'];

// Modalidad: cómo se preparó lo que se dice.
export const MODES = {
  improvisado: { name: 'Improvisado', desc: 'Sin preparar: te dan el tema y hablas.' },
  preparado: { name: 'Preparado', desc: 'Lo pensaste o ensayaste antes.' },
  leido: { name: 'Leído', desc: 'Lees un texto en voz alta.' },
};
