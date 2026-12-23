// Generador de temas: combina plantillas con listas, así salen miles de temas distintos.
// Recuerda los últimos que salieron para no repetirlos.
import { TEMAS, POSTURAS, PROMPTS_CONCRETOS } from './content.js';

const R = (a) => a[Math.floor(Math.random() * a.length)];
const A = (s) => s.split('|');

const PUBLICO = A('un niño de 8 años|tu abuela|un extraterrestre que acaba de llegar|el rector de tu colegio|un grupo de turistas|tus compañeros de clase|un inversionista que tiene un minuto|alguien que nunca ha salido de su pueblo|un equipo que perdió la final|tu yo de hace cinco años|un jurado muy serio|un amigo que está desanimado');
const COSAS = A('el internet|la fotosíntesis|el dinero|la gravedad|las vacunas|la inteligencia artificial|la democracia|un volcán|el ciclo del agua|la música|los sueños|el reciclaje|los terremotos|el sistema solar|la memoria|el fútbol|un arcoíris|la electricidad|los impuestos|el café|el ajedrez|las redes sociales|la amistad|el tiempo|los idiomas|un avión|la Bolsa|el cerebro|los colores|el miedo|los océanos|la luna|las abejas|los dinosaurios|el chocolate|la lluvia|los mapas|las pirámides|la risa|los volcanes|la luz|el sueño|los planetas|el corazón|los números|la televisión|el reciclaje de plástico|las estrellas|los robots|la selva');
const AFIRMA = A('vale la pena madrugar|todo el mundo debería aprender a cocinar|las vacaciones deberían ser más largas|leer es mejor que ver la película|los videojuegos enseñan cosas útiles|es mejor tener pocos amigos buenos|viajar enseña más que el colegio|el deporte debería ser obligatorio|la ciudad es mejor que el campo|los animales deberían tener derechos|hay que aprender a fallar|el uniforme escolar es buena idea|es mejor ahorrar que gastar|los celulares nos alejan|el trabajo en equipo es mejor que el individual|la puntualidad dice mucho de alguien|hay que probar comida nueva siempre|el arte es tan importante como las matemáticas|deberíamos usar más la bicicleta|reír es la mejor medicina|aprender un idioma abre puertas|el silencio es necesario|las mascotas hacen mejores a las personas|hay que leer las noticias todos los días|es bueno aburrirse a veces|la comida casera es la mejor|todos deberían aprender primeros auxilios|equivocarse es parte de aprender|los exámenes no miden todo lo que sabes|ayudar a otros te hace más feliz');
const OBJETOS = A('un lápiz|una cuchara|una silla vieja|una piedra|un paraguas|un calcetín perdido|una botella vacía|una vela|un reloj que no funciona|un cuaderno en blanco|unas gafas de sol|una maleta|un control remoto|una planta pequeña|una linterna|una taza|un balón desinflado|una llave sin cerradura|un mapa antiguo|una bufanda');
const LUGARES = A('tu cuarto|la cocina de tu casa|un mercado|la playa|tu colegio|una biblioteca|un estadio lleno|un bosque de noche|un aeropuerto|la plaza principal|un hospital|un parque de diversiones|la cima de una montaña|un bus lleno|un museo');
const SITUA = A('ganaras la lotería mañana|pudieras hablar con los animales|fueras alcalde por un día|se fuera el internet una semana|pudieras viajar al pasado una vez|tuvieras que vivir sin celular un mes|pudieras aprender cualquier habilidad en un día|te nombraran capitán de un barco|despertaras siendo invisible|tuvieras que dar clase mañana a tu curso|pudieras cambiar una regla del mundo|tuvieras que organizar una fiesta para 100 personas|te perdieras en una ciudad que no conoces|pudieras cenar con cualquier persona de la historia');
const AREAS = A('el estudio|la amistad|el dinero|la salud|la familia|el miedo|el tiempo|los errores|el deporte|la confianza en ti|los sueños|la disciplina');
const RECUERDOS = A('la primera vez que tuviste miedo|un día que te reíste mucho|una vez que te equivocaste y aprendiste|un viaje que recuerdes|la mejor comida que has probado|una persona que te cambió la forma de pensar|un logro del que estés orgulloso|un día que todo salió mal|la vez que más nervioso estuviste|un regalo que no olvidas|tu primer día en un lugar nuevo|una vez que ayudaste a alguien');
const PROFES = A('astronauta|chef|presidente|profesor|futbolista|médico|piloto|detective|inventor|youtuber|arquitecto|bombero|científico|músico|guía de museo|alcalde|entrenador|periodista|veterinario|director de cine');
const PAR = [['el perro', 'el gato'], ['la mañana', 'la noche'], ['el mar', 'la montaña'], ['leer', 'escuchar'], ['el verano', 'el invierno'], ['estudiar solo', 'estudiar en grupo'], ['la ciudad', 'el campo'], ['el cine', 'las series'], ['el té', 'el café'], ['escribir a mano', 'escribir en computador'], ['el fútbol', 'el baloncesto'], ['hablar', 'escuchar']];
const PREGS = A('¿Cuál es tu mayor fortaleza y cómo lo demuestras?|¿Qué harías distinto si empezaras de nuevo este año?|¿Qué te hace diferente de los demás?|¿Cuál ha sido tu mayor reto?|¿Qué te gustaría estar haciendo en diez años?|¿Qué aprendiste de tu último error?|¿A quién admiras y por qué?|¿Qué cambiarías de tu ciudad?|¿Cómo reaccionas cuando algo sale mal?|¿Qué es el éxito para ti?|¿Qué haces cuando no estás de acuerdo con alguien?|¿Por qué deberíamos elegirte a ti?|¿Qué libro, película o canción te marcó?|¿Qué harías con un día libre sin límites?|¿Cuál es la mejor decisión que has tomado?|¿Qué hábito te gustaría tener?|¿Qué te pone nervioso y cómo lo manejas?|¿Qué opinas del trabajo en equipo?');

const GEN = {
  libre: [
    () => R(TEMAS),
    () => `Explícale ${R(COSAS)} a ${R(PUBLICO)}`,
    () => `¿Qué harías si ${R(SITUA)}?`,
    () => `Cuenta ${R(RECUERDOS)}`,
    () => `Convence a ${R(PUBLICO)} de que ${R(AFIRMA)}`,
    () => { const [x, y] = R(PAR); return `¿Qué prefieres: ${x} o ${y}? Defiende tu elección`; },
    () => `Un consejo sobre ${R(AREAS)} para ${R(PUBLICO)}`,
    () => `Describe ${R(LUGARES)} para que alguien lo imagine con los ojos cerrados`,
    () => R(PREGS),
    () => `Da tres razones de por qué ${R(AFIRMA)}`,
    () => `¿Qué aprendiste de ${R(RECUERDOS).replace(/^la |^el |^un |^una /, (m) => m)}?`,
    () => `Describe ${R(LUGARES)} a ${R(PUBLICO)}`,
    () => `Lo que nadie te dice sobre ${R(AREAS)}`,
    () => `Si fueras ${R(PROFES)} por un día, ¿qué harías?`,
    () => `¿Cómo sería el mundo sin ${R(COSAS)}?`,
    () => `Inventa un deporte nuevo que se juegue en ${R(LUGARES)}`,
    () => `Explica por qué vale la pena entender ${R(COSAS)}`,
    () => `Un día en la vida de un ${R(PROFES)}`,
  ],
  opinion: [() => `${R(AFIRMA).replace(/^./, (c) => c.toUpperCase())}`, () => R(POSTURAS), () => { const [x, y] = R(PAR); return `${x[0].toUpperCase() + x.slice(1)} es mejor que ${y}`; }],
  explicar: [() => `Explícale ${R(COSAS)} a ${R(PUBLICO)}`, () => R(PROMPTS_CONCRETOS), () => `Explica cómo funciona ${R(COSAS)} en un minuto`],
  historia: [() => `Cuenta ${R(RECUERDOS)}`, () => `Inventa qué pasaría si ${R(SITUA)}`, () => `Cuenta una historia que pase en ${R(LUGARES)}`],
  venta: [() => `Vende ${R(OBJETOS)} como si fuera el mejor invento del mundo`, () => `Presenta en un minuto un servicio nuevo para ${R(LUGARES)}`, () => `Convence a ${R(PUBLICO)} de comprar ${R(OBJETOS)}`],
  pregunta: [() => R(PREGS)],
  objeto: [() => R(OBJETOS)],
  experto: [() => `La historia secreta de ${R(OBJETOS)}`, () => `Por qué ${R(COSAS)} va a cambiar en el futuro`, () => `Los tres errores más comunes con ${R(COSAS)}`, () => `Cómo ser el mejor del mundo en ${R(A('hacer filas|perder las llaves|dormir siesta|elegir sandías|ordenar el cuarto|comer helado sin mancharse|levantarse temprano|saludar|esperar el bus|tomar fotos'))}`],
};

function used() { try { return JSON.parse(localStorage.getItem('temas-usados') || '[]'); } catch (e) { return []; } }
function remember(t) { try { const u = used(); u.push(t); localStorage.setItem('temas-usados', JSON.stringify(u.slice(-500))); } catch (e) { void e; } }

// Un tema nuevo del tipo pedido, que no haya salido en los últimos 500
export function freshTopic(kind = 'libre') {
  const gens = GEN[kind] || GEN.libre; const seen = new Set(used());
  let t = '';
  for (let k = 0; k < 40; k++) { t = R(gens)(); if (!seen.has(t)) break; }
  remember(t); return t;
}
export const freshMany = (kind, n) => { const out = []; for (let i = 0; i < n * 3 && out.length < n; i++) { const t = freshTopic(kind); if (!out.includes(t)) out.push(t); } return out; };
export const topicCount = () => TEMAS.length + PUBLICO.length * COSAS.length * 2 + AFIRMA.length * 2 + LUGARES.length * PUBLICO.length + PROFES.length * 2 + COSAS.length * 2 + AREAS.length + RECUERDOS.length + SITUA.length * 2 + RECUERDOS.length + PUBLICO.length * AFIRMA.length + PAR.length + AREAS.length * PUBLICO.length + LUGARES.length * 2 + PREGS.length + OBJETOS.length * PUBLICO.length * 2;
