// Comunicación en el trabajo: situaciones reales con su contexto (con quién hablas, qué pasa y qué tienes que lograr),
// evaluadas con lo que se espera en cada una. Se basa en guías profesionales conocidas:
//  - Malas noticias: aviso breve, la noticia clara al principio (sin rodeos largos), la razón, reconocer el impacto,
//    escuchar y dar los próximos pasos. En despidos lo que más pesa es la justicia en el trato y explicar con hechos.
//  - Entrevistas conductuales: método STAR (situación corta, tarea, lo que hiciste tú con "yo", resultado con datos).
//  - Retroalimentación: SBI (situación, comportamiento, impacto) + un pedido claro + una pregunta abierta, sin etiquetar a la persona.
//  - Reportes en reuniones: la conclusión primero (lo que importa en la primera frase), datos, riesgos y lo que necesitas.
//  - Decir que no, admitir un error, cliente molesto, pedir aumento, defender una idea y proponer a la gerencia.
import { analyzeLanguage, findPhrases } from './lang.js';
import { norm } from './fillers.js';
import { pick } from './content.js';

const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nFill = (a) => a.counts.muletillas + a.counts.rellenos;
const P = (s) => s.split('|').map((x) => x.trim().split(/\s+/).map(norm).filter(Boolean).join(' ')).filter(Boolean);
const noWords = 'Para evaluar esta situación necesito pasar tu voz a texto (actívalo en Ajustes).';

// ---------- lectores de la toma ----------
const toks = (a) => (a.words || []).map((w) => norm(w.w));
// Primera vez que aparece alguna de las frases: { t, label } o null
export function firstOf(a, phrases) {
  const N = toks(a); const f = findPhrases(N, phrases)[0];
  return f ? { t: a.words[f.i].s, label: a.words.slice(f.i, f.i + f.n).map((w) => w.w.replace(/[.,;:?!¿¡]/g, '')).join(' ') } : null;
}
export function allOf(a, phrases) {
  const N = toks(a);
  return findPhrases(N, phrases).map((f) => ({ t: a.words[f.i].s, label: a.words.slice(f.i, f.i + f.n).map((w) => w.w.replace(/[.,;:?!¿¡]/g, '')).join(' ') }));
}
const STOP_ACC = new Set(['que', 'aqui', 'asi', 'alli', 'ahi', 'si', 'mi', 'tambien', 'cafe', 'bebe', 'menu', 'ti', 'ademas', 'jamas', 'despues', 'quiza', 'aca', 'alla', 'esta', 'estan', 'esta', 'sera', 'hara', 'podra', 'tendra', 'debera', 'mama', 'papa', 'ojala', 'tu', 'el', 'ahi']);
const YO_IRR = new Set(['hice', 'dije', 'puse', 'tuve', 'fui', 'propuse', 'supe', 'quise', 'pude', 'traje', 'conduje', 'estuve', 'vine', 'anduve', 'deshice', 'rehice', 'dispuse', 'supuse', 'obtuve', 'mantuve', 'contribui', 'construi', 'distribui']);
// Verbos en primera persona del pasado: "yo" (hablé, decidí, propuse) contra "nosotros" (hicimos, logramos)
export function persons(a) {
  let yo = 0, nos = 0;
  for (const w of a.words || []) {
    const raw = w.w.toLowerCase().replace(/[.,;:?!¿¡"«»]/g, ''); const n = norm(raw);
    if (YO_IRR.has(n) || (/[a-zñ]{3,}[éí]$/.test(raw) && !STOP_ACC.has(n))) yo++;
    else if (/^(hicimos|tuvimos|fuimos|pusimos|propusimos|dijimos|pudimos|estuvimos|[a-zñ]{3,}(amos|imos))$/.test(n) && !/^(vamos|tenemos|podemos|queremos|somos|estamos|debemos|necesitamos|hacemos)$/.test(n)) nos++;
  }
  return { yo, nos };
}
export const numbers = (a) => (a.words || []).filter((w) => /\d/.test(w.w) || /^(mil|millon|millones|ciento|cientos|doble|triple|mitad|porciento|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|treinta|cuarenta|cincuenta|cien)$/.test(norm(w.w))).length;
const questions = (a) => (a.sentences || []).filter((s) => s.question).length;
const lastFirm = (a) => { const st = (a.sentences || []).filter((s) => !s.question && s.fin != null); return st.length ? st[st.length - 1].fin < -1 : null; };
const pausesAfter = (a, t, within = 6) => (a.pauses || []).filter((p) => p.at >= t && p.at <= t + within && p.len >= 0.8);

// Frases que buscan los criterios (sin tildes, en minúscula)
const W = {
  aviso: P('tengo que contarte|tengo que decirte|tengo una noticia|tengo noticias|no es facil|no es una buena noticia|no son buenas noticias|una noticia dificil|quiero ser directo|quiero ser directa|quiero ser claro|quiero ser clara|voy a ser directo|voy a ser directa|vengo a contarte|necesito contarte|necesito hablar contigo|quiero hablar contigo de algo|lamentablemente|desafortunadamente|por desgracia'),
  razon: P('porque|debido a|la razon|el motivo|ya que|se decidio|la decision|tomamos la decision|tomaron la decision|se tomo la decision|por eso|dado que|a causa de|los resultados|el presupuesto'),
  empatia: P('entiendo|imagino|se que|se lo importante|lamento|siento mucho|me imagino|es normal que|tiene sentido que|comprendo|es dificil|se que esto|valoro|aprecio|reconozco|tu esfuerzo|su esfuerzo|tienes razon en|tiene razon en|es completamente normal|es valido'),
  pasos: P('lo que sigue|el siguiente paso|los siguientes pasos|el proximo paso|proximos pasos|a partir de|vamos a|voy a|te propongo|le propongo|propongo|puedes contar|puede contar|cuentas conmigo|cuenta conmigo|te voy a acompanar|lo que vamos a hacer|lo que si podemos|lo que si puedo|la proxima semana|manana|esta semana|el lunes|nos reunimos|hablemos|te apoyo|vamos a revisar|podemos revisar|de aqui en adelante'),
  minimiza: P('no es para tanto|tranquilo|tranquila|calmate|calmese|no exageres|no exagere|no te preocupes|no se preocupe|no es grave|no pasa nada|mira el lado positivo|al menos|por lo menos|hay cosas peores|podria ser peor'),
  culpa: P('no es mi culpa|no fue mi culpa|yo no tuve nada que ver|son ordenes|ordenes de arriba|yo solo soy|a mi me dijeron|yo no decidi|no depende de mi|eso no es mio|es culpa de|la culpa es'),
  esperanza: P('a lo mejor se puede|tal vez cambie|tal vez se pueda|vere que puedo hacer|voy a ver que puedo hacer|puede que se revierta|quizas mas adelante cambie|no es definitivo|todavia no es seguro|a lo mejor no'),
  escucha: P('que piensas|que opinas|como lo ves|como te sientes|que te preocupa|cuentame|que necesitas|como te puedo ayudar|en que te puedo ayudar|quieres contarme|tienes alguna pregunta|tiene alguna pregunta|que preguntas tienes'),
  admitir: P('me equivoque|fue mi error|fue un error mio|cometi un error|es mi responsabilidad|fue mi responsabilidad|asumo la responsabilidad|me hago responsable|la culpa es mia|fue culpa mia|yo me equivoque|fallé|falle|se me paso|no lo revise|no revise'),
  excusa: P('es que|no fue mi culpa|el sistema|me dijeron|nadie me dijo|no me avisaron|no tenia tiempo|estaba muy ocupado|estaba muy ocupada|fue por culpa|la culpa fue|no es mi culpa'),
  corregi: P('ya corregi|ya lo corregi|ya envie|ya hable|ya llame|ya avise|lo que hice fue|ya arregle|ya solucione|ya esta corregido|ya quedo|ya revise|lo corregi|lo solucione|envie la version|mande la version'),
  prevenir: P('para que no vuelva|para que no se repita|a partir de ahora|de ahora en adelante|desde ahora|voy a revisar|voy a implementar|voy a poner|voy a agregar|una lista de chequeo|doble revision|un control|una alarma|un recordatorio|nunca mas|en adelante'),
  perdon: P('perdon|perdoname|perdone|disculpa|disculpe|disculpas|lo siento|mil disculpas|pido disculpas|le pido disculpas|te pido disculpas'),
  estado: P('en resumen|en pocas palabras|lo importante es|la conclusion es|el estado es|estamos|vamos bien|vamos atrasados|vamos con retraso|vamos al dia|vamos adelantados|estamos en riesgo|esta en riesgo|terminamos|completamos|el proyecto esta|el avance es|llevamos|vamos en'),
  riesgo: P('riesgo|el riesgo|un riesgo|el problema|un problema|bloqueo|bloqueado|retraso|atraso|preocupa|me preocupa|lo que puede pasar|podria retrasar|dependemos de'),
  pido: P('necesito|necesitamos|les pido|le pido|te pido|les propongo|propongo|solicito|quiero pedir|quiero proponer|mi propuesta es|mi pedido es|requiero|pido que|lo que necesito|lo que les pido|aprobar|que aprueben|su aprobacion|tu aprobacion'),
  reconoce: P('entiendo|tienes razon|tiene razon|es cierto que|es verdad que|buen punto|entiendo la preocupacion|entiendo tu preocupacion|tiene sentido|vale la pena revisarlo|comprendo|lo que dices'),
  novedad: P('lo diferente|la diferencia|lo que cambio|lo que cambia|esta vez|ahora tenemos|ahora contamos|a diferencia de|desde entonces|lo nuevo|aprendimos|los datos muestran|los datos dicen|segun los datos|segun las cifras|hicimos una prueba'),
  propone: P('propongo|que tal si|hagamos|podemos probar|probemos|hagamos una prueba|un piloto|una prueba piloto|mi propuesta|sugiero|le sugiero|te sugiero|podriamos|que les parece si|que te parece si'),
  no: P('no puedo|no voy a poder|no podria|no alcanzo|no me alcanza|no es posible|no puedo asumir|no puedo tomar|no lo puedo|no podre|no tengo capacidad|tengo que decir que no|mi respuesta es no|no seria responsable'),
  alterna: P('lo que si puedo|lo que puedo hacer|puedo hacerlo si|lo puedo tomar si|si movemos|si priorizamos|que priorizamos|cual priorizamos|que quieres que deje|que prefieres que deje|puedo a partir del|despues del|la proxima semana|a partir del|puedo ayudar con|puedo apoyar con|te propongo|le propongo|otra opcion|una alternativa|alguien mas'),
  sit: P('cuando|en mi anterior|en mi trabajo|en la empresa|en la universidad|en el colegio|una vez|hace un|hace unos|hace dos|hace tres|el ano pasado|el semestre|trabajaba|estaba trabajando|estaba en|en un proyecto|en el proyecto'),
  tarea: P('tenia que|mi tarea|mi responsabilidad|el objetivo|el reto|me pidieron|me encargaron|debia|habia que|necesitabamos|el problema era|me toco'),
  result: P('resultado|el resultado|logramos|logre|consegui|conseguimos|al final|finalmente|gracias a eso|gracias a esto|como resultado|aprendi|lo que aprendi|se redujo|se redujeron|aumento|aumentaron|mejoro|mejoraron|ahorramos|ahorre|terminamos a tiempo|cumplimos|cumpli'),
  presente: P('actualmente|hoy|ahora|trabajo como|trabajo en|estudio|me dedico|soy|estoy terminando|estoy estudiando|me desempeno'),
  pasado: P('antes|durante|trabaje|estudie|me gradue|tengo experiencia|anos de experiencia|he trabajado|estuve|fui|empece|comence|lidere|coordine|participe'),
  futuro: P('me interesa|quiero|busco|este puesto|esta empresa|este cargo|esta posicion|aportar|me gustaria|me veo|mi objetivo|me motiva|por eso estoy aqui|por eso me postule|por eso quiero'),
  negativo: P('era malo|era mala|pesimo|pesima|horrible|injusto|injusta|me trataban mal|mi jefe era|odiaba|no soportaba|toxico|toxica|un desastre|incompetente|incompetentes'),
  positivo: P('aprendi|estoy trabajando en|estoy mejorando|lo que hago ahora|por eso|ahora|me ayudo|me sirvio|me permitio|crecer|una oportunidad|busco crecer'),
  especifico: P('el martes|el lunes|el miercoles|el jueves|el viernes|ayer|la semana pasada|esta semana|esta manana|en la reunion|en la ultima reunion|en el informe|en la entrega|con el cliente|el dia|hoy|hace dos dias|tres veces|dos veces|el mes pasado'),
  impacto: P('eso hizo que|esto hizo que|eso causo|el efecto|el impacto|como consecuencia|eso afecta|esto afecta|afecto|afecta|eso genero|hizo que|significo que|nos obligo|el cliente noto|el equipo tuvo que|retraso'),
  generaliza: P('siempre|nunca|todo el tiempo|cada vez|eres|tu actitud|tu problema es|irresponsable|flojo|floja|desordenado|desordenada|perezoso|perezosa|descuidado|descuidada|no te importa|no te interesa'),
  solucion: P('hoy mismo|hoy|manana|antes del|antes de las|en las proximas|en 24 horas|en 48 horas|esta semana|le enviamos|le vamos a enviar|vamos a reponer|le reponemos|le devolvemos|reembolso|reemplazo|sin costo|le asigno|personalmente|yo mismo|yo misma|le llamo|le escribo|voy a estar pendiente|le confirmo'),
  usted: P('usted|ustedes|su pedido|su empresa|le entiendo|le pido|le ofrezco|le propongo|le confirmo|lo entiendo perfectamente|la entiendo'),
  promesa: P('le prometo que nunca|te prometo que nunca|nunca mas va a pasar|jamas volvera|nunca volvera a pasar|le garantizo que nunca'),
  logro: P('logre|consegui|aumente|reduje|mejore|lidere|implemente|ahorre|cumpli|supere|crecio|crecieron|gracias a mi|mis resultados|los resultados|he logrado|he conseguido|asumi'),
  debil: P('si se puede|si es posible|no se si|no se si sea|solo queria|solo quiero|un poquito|si no es mucha molestia|perdon por|disculpa que|se que es dificil pero|si no se puede no importa|lo que usted diga|lo que tu digas'),
  beneficio: P('vamos a ahorrar|ahorrariamos|ahorro|aumentar|reducir|reduciria|mejorar|mejoraria|ganar|ganariamos|beneficio|el retorno|en pesos|millones|por ciento|clientes|ventas|tiempo|horas'),
  decision: P('les pido que|le pido que|te pido que|necesito que aprueben|necesito su aprobacion|necesito tu aprobacion|que aprueben|podemos empezar|empecemos|la decision que necesito|lo que necesito hoy|aprobemos|me dan luz verde|me dan el visto bueno|podemos arrancar|arrancamos'),
};

// ---------- cómo se dijo (vale para todas las situaciones) ----------
function delivery(a, L, { wpm = [120, 170] } = {}) {
  const min = Math.max(0.5, a.talkDur / 60); const fpm = nFill(a) / min; const h = L.clarity.hedges.length; const firm = lastFirm(a); const r = a.rate.wpm || 0;
  let s = 20 - Math.min(8, fpm * 1.6) - Math.min(6, h * 1.5) - (firm === false ? 3 : 0) - (r && (r < wpm[0] - 15 || r > wpm[1] + 20) ? 3 : 0);
  const lines = [];
  lines.push(nFill(a) ? `${nFill(a)} muletillas (${fpm.toFixed(1)} por minuto).` : 'Sin muletillas.');
  if (h) lines.push(`${h} frases que restan firmeza: ${[...new Set(L.clarity.hedges.map((x) => x.label || x.p))].slice(0, 3).join(', ')}.`);
  if (r) lines.push(r < wpm[0] - 15 ? `Hablaste lento (${r} palabras por minuto).` : r > wpm[1] + 20 ? `Hablaste rápido (${r} palabras por minuto): en esta situación conviene ir más calmado.` : `Buena velocidad (${r} palabras por minuto).`);
  if (firm != null) lines.push(firm ? 'Cerraste con el tono abajo: suena seguro.' : 'Tu última frase terminó subiendo: suena a duda.');
  return { s: Math.max(0, s), lines };
}
// Une los criterios: cada uno { w (peso), v (0 a 1), ok, bad } → nota y líneas con ✓ / ✗
function grade(crit, del, extra = []) {
  const tw = crit.reduce((x, c) => x + c.w, 0) || 1; const got = crit.reduce((x, c) => x + c.w * Math.max(0, Math.min(1, c.v)), 0);
  const score = clamp((got / tw) * 80 + del.s);
  const lines = [...crit.map((c) => (c.v >= 0.66 ? `✓ ${c.ok}` : `✗ ${c.bad}`)), ...extra, ...del.lines];
  return { score, lines };
}
const need = (a) => (a.hasWords && (a.words || []).length >= 6);
const ctxOf = (b) => ({ type: b.ctxType || 'laboral', topic: b.topic || '' });

// ---------- las situaciones ----------
const MALAS = [
  { who: 'Tu equipo (5 personas)', sit: 'La gerencia canceló el proyecto en el que tu equipo lleva cuatro meses trabajando. Nadie pierde su puesto, pero el trabajo se archiva y pasan a otro proyecto el lunes.', keys: 'cancel|cancela|cancelo|cancelado|cancelaron|archiv|archiva|archivamos|no va a seguir|no sigue|no continua|se detiene|se termina|se acaba|cerramos el proyecto|se cierra|se suspende|suspendieron|dejamos el proyecto', react: '¿Cuatro meses para nada? ¿Y por qué nadie nos avisó antes?' },
  { who: 'Laura, una colaboradora tuya', sit: 'Laura se postuló a un ascenso que esperaba hace un año. Eligieron a otra persona con más experiencia en manejo de clientes.', keys: 'no fue elegida|no te eligieron|no te escogieron|no quedaste|eligieron a|escogieron a|elegimos a|escogimos a|decidieron por|decidimos por|se lo dieron a|se le dio a|otra persona|no fue aprobado|no se aprobo|no fue aprobada|el ascenso fue para|no obtuviste|no lo obtuviste|no te lo dieron|no vas a tener el ascenso|no vas a recibir el ascenso', react: 'No lo puedo creer. Llevo un año preparándome para esto. ¿Qué más tenía que hacer?' },
  { who: 'Don Ricardo, un cliente importante', sit: 'El pedido que Don Ricardo espera para el día 15 va a llegar con tres semanas de retraso porque el proveedor de una pieza falló.', keys: 'retraso|retrasa|retrasado|atraso|atrasado|tres semanas|no va a llegar|no llega|no podemos entregar|no vamos a poder entregar|llegara el|va a llegar el|se demora|demora|se corre la fecha|nueva fecha', react: 'Esto me pone en un problema muy serio con mis propios clientes. ¿Cómo me van a responder?' },
  { who: 'Andrés, un compañero de otra área', sit: 'Andrés presentó una propuesta para el nuevo sistema de turnos. El comité eligió otra opción más barata y te pidió a ti que se lo comuniques.', keys: 'no fue elegida|no la eligieron|no la escogieron|eligieron otra|escogieron otra|eligio otra|escogio otra|se eligio otra|no fue aprobada|no se aprobo|no la aprobaron|no quedo|otra opcion|otra propuesta|no va a seguir', react: 'Ah, perfecto. O sea que todo el trabajo que hice no sirvió de nada.' },
  { who: 'Tu equipo (8 personas)', sit: 'Por resultados del año, la empresa elimina el bono de fin de año. Los salarios no cambian y se revisará de nuevo en seis meses.', keys: 'no habra bono|no va a haber bono|no vamos a tener bono|sin bono|elimina|eliminar|eliminado|eliminaron|se suspende|suspendido|no hay bono|no van a recibir|no vamos a recibir|no se va a pagar|no se pagara', react: 'Con eso contábamos muchos para pagar deudas. ¿Y los directivos sí van a tener el suyo?' },
  { who: 'Camila, que hizo prácticas contigo', sit: 'Camila terminó sus prácticas y esperaba quedarse contratada. No hay presupuesto para abrir la plaza este año.', keys: 'no vamos a poder contratarte|no podemos contratarte|no te podemos contratar|no vamos a poder ofrecerte|no hay presupuesto|no hay plaza|no se abre|no se va a abrir|no vas a quedar|no quedas|no podemos ofrecerte|no te vamos a poder contratar', react: '¿En serio? Me dijeron que tenía muchas posibilidades. Ya había rechazado otra oferta.' },
];
const ERRORES = [
  { who: 'Tu jefa, Marta', sit: 'Enviaste al cliente un informe con una cifra equivocada: pusiste ventas de 120 millones cuando eran 102. El cliente ya lo vio.' },
  { who: 'Tu jefe, Felipe', sit: 'Se te pasó la fecha para enviar una cotización a un cliente nuevo y el cliente escogió a otro proveedor.' },
  { who: 'Doña Patricia, una clienta', sit: 'Programaste mal la entrega y su pedido llegó a la sede equivocada. Lo necesitaba para un evento mañana.' },
  { who: 'Tu equipo', sit: 'Borraste por accidente una carpeta compartida con el trabajo de la semana. Ya pediste recuperarla y sistemas dice que estará mañana.' },
];
const REPORTES = [
  { sit: 'El lanzamiento de la nueva página web: van una semana atrasados porque las pruebas encontraron 14 errores; ya corrigieron 9.', who: 'La reunión semanal con la gerencia (5 personas)' },
  { sit: 'La campaña de ventas del trimestre: llevan el 70 % de la meta a falta de tres semanas; la región norte está por debajo.', who: 'El comité comercial' },
  { sit: 'La mudanza de la oficina: todo listo menos la conexión a internet, que el proveedor promete para el jueves.', who: 'Tu jefe y dos áreas más' },
  { sit: 'El nuevo sistema de facturación: funciona en dos de tres sedes; en la tercera falta capacitar a 12 personas.', who: 'La reunión de directores' },
];
const OBJECIONES = [
  { idea: 'trabajar desde casa dos días a la semana', obj: 'Eso ya lo intentamos hace dos años y la gente rendía menos.' },
  { idea: 'automatizar los reportes semanales con una herramienta', obj: 'No tenemos presupuesto para eso, y además los reportes funcionan bien así.' },
  { idea: 'cambiar la reunión diaria por un reporte escrito', obj: 'Sin la reunión diaria cada uno va a hacer lo que quiera.' },
  { idea: 'abrir un canal de ventas por redes sociales', obj: 'Nuestros clientes no compran por redes, eso es para empresas jóvenes.' },
];
const PEDIDOS = [
  { who: 'Tu jefe', ask: 'Necesito que me armes la presentación para la junta del viernes, es urgente.', sit: 'Ya tienes dos entregas grandes esta semana que él mismo te pidió.' },
  { who: 'Una compañera de otra área', ask: '¿Me ayudas con el inventario este sábado? Seguro son solo unas horitas.', sit: 'El sábado tienes un compromiso y además no es tu responsabilidad.' },
  { who: 'Tu jefa', ask: 'Quiero que lideres también el proyecto nuevo, empezando mañana.', sit: 'Ya lideras uno que está en su etapa más crítica y te quedarías sin tiempo para hacerlo bien.' },
];
const FEEDBACK = [
  { who: 'Sebastián, de tu equipo', sit: 'Sebastián llegó tarde a tres de las últimas cinco reuniones con clientes; el martes el cliente tuvo que esperarlo 15 minutos.', react: 'Pues yo no lo veo así. El tráfico es terrible y siempre me quedo hasta tarde.' },
  { who: 'Valentina, de tu equipo', sit: 'Los dos últimos informes de Valentina tenían errores en las cifras que el cliente encontró antes que ustedes.', react: 'Es que me dan todo a última hora. No es solo culpa mía.' },
  { who: 'Mateo, de tu equipo', sit: 'En las reuniones Mateo interrumpe a los demás; en la última, la nueva compañera no pudo terminar de presentar su idea.', react: '¿En serio? No me había dado cuenta. Solo quería aportar.' },
  { who: 'Daniela, de tu equipo', sit: 'Daniela no avisa cuando un trabajo se va a retrasar; ayer te enteraste por el cliente de que la entrega no estaba lista.', react: 'Pensé que lo iba a alcanzar a terminar. No quería molestarte.' },
];
const CLIENTES = [
  { who: 'El señor Gómez, cliente de hace años', say: 'Es la tercera vez este mes que el pedido llega incompleto. Estoy pensando seriamente en cambiar de proveedor.', react: 'Eso mismo me dijeron la vez pasada. ¿Por qué ahora sí debería creerles?' },
  { who: 'La señora Ruiz', say: 'Llevo una semana esperando que me devuelvan la llamada sobre mi factura y nadie me responde.', react: 'Ya no quiero excusas, quiero que me digan cuándo lo van a arreglar.' },
  { who: 'Un cliente de una empresa grande', say: 'El sistema que nos instalaron se cae todos los días y mi equipo no puede trabajar.', react: 'Necesito algo concreto hoy. Mi jefe me está pidiendo explicaciones.' },
];
const PROPUESTAS = [
  'contratar a una persona más para atención al cliente, porque los tiempos de respuesta pasaron de 1 a 3 días',
  'cambiar de proveedor de transporte: el actual llega tarde en el 20 % de los envíos',
  'invertir en capacitación en ventas para el equipo, que no cumplió la meta en dos trimestres',
  'implementar una herramienta para firmar contratos en línea y dejar de imprimir',
];
const CONDUCTUALES = [
  'Cuéntame de una vez que tuviste un conflicto con un compañero de trabajo o de estudio. ¿Qué hiciste?',
  'Háblame de un error que hayas cometido y cómo lo manejaste.',
  'Cuéntame de una vez que tuviste una fecha límite casi imposible de cumplir.',
  'Dame un ejemplo de una vez que convenciste a alguien que no estaba de acuerdo contigo.',
  'Cuéntame de una vez que lideraste algo sin ser el jefe.',
  'Háblame de una vez que recibiste una crítica dura. ¿Qué hiciste con ella?',
  'Cuéntame de un problema difícil que hayas resuelto. ¿Cómo lo hiciste?',
  'Dame un ejemplo de una vez que tuviste que aprender algo nuevo muy rápido.',
];
const INCOMODAS = [
  { q: '¿Cuál es tu mayor debilidad?', k: 'debilidad' },
  { q: '¿Por qué dejaste tu último trabajo?', k: 'salida' },
  { q: '¿Cuánto esperas ganar en este puesto?', k: 'salario' },
  { q: '¿Por qué deberíamos contratarte a ti y no a otra persona?', k: 'porque' },
  { q: 'Veo un tiempo sin trabajar en tu hoja de vida. ¿Qué pasó?', k: 'vacio' },
  { q: '¿Dónde te ves en cinco años?', k: 'futuro' },
  { q: 'No tienes toda la experiencia que pedimos. ¿Por qué crees que puedes hacerlo?', k: 'porque' },
];

const roleTxt = (p) => (p && p.role ? `el puesto de ${p.role}${p.field ? ` (${p.field})` : ''}` : 'un puesto que te interese');
const brief = (o) => `<div class="brief">${o.who ? `<p><b>Con quién hablas:</b> ${esc(o.who)}</p>` : ''}${o.sit ? `<p><b>Qué pasa:</b> ${esc(o.sit)}</p>` : ''}${o.goal ? `<p><b>Tu objetivo:</b> ${esc(o.goal)}</p>` : ''}${o.steps ? `<p class="hint"><b>Cómo hacerlo bien:</b> ${esc(o.steps.join(' → '))}</p>` : ''}</div>`;
const say = (t) => `<p class="topic">«${esc(t)}»</p>`;

// Cada situación es un "ejercicio" más de la app (mismo flujo de grabación e informe), con work: datos del contexto
export const WORK_GROUPS = [
  { id: 'entrevista', name: 'Entrevistas de trabajo', ids: ['t_presentate', 't_conductual', 't_incomoda'] },
  { id: 'noticias', name: 'Noticias difíciles y errores', ids: ['t_malanoticia', 't_error'] },
  { id: 'reuniones', name: 'Reuniones', ids: ['t_reporte', 't_objecion', 't_decirno'] },
  { id: 'liderar', name: 'Liderar y dar retroalimentación', ids: ['t_feedback'] },
  { id: 'clientes', name: 'Clientes, negociación y propuestas', ids: ['t_cliente', 't_aumento', 't_propuesta'] },
];

export const WORK = {
  t_presentate: {
    name: '"Háblame de ti"', trains: 'Entrevista', min: 2, needsWords: true, mode: 'preparado', work: true,
    desc: 'La primera pregunta de casi toda entrevista. En 60 a 90 segundos: quién eres hoy, qué has hecho que importa para el puesto y por qué quieres este trabajo.',
    build: ({ profile }) => { const p = { who: 'Una reclutadora en la primera entrevista', sit: `Te entrevistan para ${roleTxt(profile)}. Es el comienzo de la entrevista.`, goal: 'Que en un minuto entienda quién eres, qué sabes hacer y por qué encajas.', steps: ['Hoy: qué haces ahora', 'Antes: 1 o 2 logros con datos', 'Futuro: por qué este puesto'] };
      return { ctxType: 'entrevista', topic: `presentarme en una entrevista para ${roleTxt(profile)}`, work: { ...p, judge: 'una reclutadora con experiencia', crit: 'Fórmula presente, pasado y futuro; logros concretos con cifras; relación clara con el puesto; 60 a 90 segundos; sin repetir la hoja de vida ni contar la vida personal.' }, takes: [{ title: 'Háblame de ti', html: brief(p) + say('Bueno, cuéntame un poco de ti.'), speakFirst: 'Bueno, cuéntame un poco de ti.', seconds: 100, minSec: 20 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_presentate', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const pr = firstOf(a, W.presente), pa = firstOf(a, W.pasado), fu = firstOf(a, W.futuro); const n = numbers(a); const d = a.talkDur;
      const crit = [
        { w: 2, v: pr ? 1 : 0, ok: `Empezaste por el presente («${pr && pr.label}»).`, bad: 'No dijiste qué haces hoy ("actualmente trabajo como…").' },
        { w: 2, v: pa ? 1 : 0, ok: 'Contaste tu experiencia previa.', bad: 'Faltó tu experiencia: qué has hecho antes que sirva para el puesto.' },
        { w: 2, v: n ? Math.min(1, n / 2) : 0, ok: `Diste ${n} datos o cifras concretas.`, bad: 'Sin cifras ni logros concretos: un número convence más que un adjetivo.' },
        { w: 3, v: fu ? 1 : 0, ok: `Conectaste con el puesto («${fu && fu.label}»).`, bad: 'No dijiste por qué quieres este puesto ni qué aportarías.' },
        { w: 2, v: d >= 45 && d <= 100 ? 1 : d >= 30 ? 0.5 : 0, ok: `Duraste ${Math.round(d)} s: buen largo.`, bad: d < 45 ? `Duraste solo ${Math.round(d)} s: quedó corto.` : `Duraste ${Math.round(d)} s: muy largo para esta pregunta.` },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_presentate', value: crit.filter((c) => c.v >= 0.66).length, label: 'de 5 claves' } }; },
  },
  t_conductual: {
    name: 'Pregunta de experiencia (STAR)', trains: 'Entrevista', min: 2.5, needsWords: true, mode: 'improvisado', work: true,
    desc: 'La pregunta que más pesa en una entrevista real: "cuéntame de una vez que…". La respondes con el método STAR: situación corta, tu tarea, lo que hiciste tú y el resultado con datos.',
    build: ({ profile }) => { const q = pick(CONDUCTUALES); const p = { who: 'El jefe del área, en la segunda entrevista', sit: `Te entrevistan para ${roleTxt(profile)}. Te va a hacer una pregunta sobre algo que ya viviste.`, goal: 'Demostrar con un caso real cómo actúas.', steps: ['Situación (breve)', 'Tu tarea', 'Lo que hiciste TÚ', 'Resultado con datos'] };
      return { ctxType: 'entrevista', topic: q, work: { ...p, says: [q], judge: 'un reclutador con experiencia en entrevistas por competencias', crit: 'Método STAR: situación y tarea en pocos segundos (máximo un 30 % del tiempo), la mayor parte en las acciones propias en primera persona ("yo hice", no "hicimos"), resultado medible y lo aprendido; caso real y concreto, no hipotético.' }, takes: [{ title: 'Pregunta de experiencia', html: brief(p) + say(q), speakFirst: q, seconds: 120, minSec: 25 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_conductual', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const s = firstOf(a, W.sit), t = firstOf(a, W.tarea), res = allOf(a, W.result); const { yo, nos } = persons(a); const n = numbers(a); const d = a.talkDur;
      const t0 = a.words[0] ? a.words[0].s : 0; const yoT = (a.words || []).find((w) => { const raw = w.w.toLowerCase().replace(/[.,;:?!¿¡]/g, ''); return YO_IRR.has(norm(raw)) || (/[a-zñ]{3,}[éí]$/.test(raw) && !STOP_ACC.has(norm(raw))); });
      const setup = yoT ? (yoT.s - t0) / Math.max(1, d) : 1;
      const crit = [
        { w: 2, v: s ? 1 : 0, ok: 'Ubicaste la situación.', bad: 'No ubicaste la situación ("cuando trabajaba en…").' },
        { w: 1, v: t ? 1 : 0, ok: 'Dijiste cuál era tu tarea o el reto.', bad: 'Faltó decir cuál era tu tarea o el reto.' },
        { w: 3, v: yo >= 3 ? 1 : yo / 3, ok: `Hablaste de lo que hiciste tú (${yo} acciones en primera persona).`, bad: `Casi no dijiste lo que hiciste tú (${yo} acciones con "yo"): el entrevistador evalúa tus acciones.` },
        { w: 1, v: nos > yo && nos >= 3 ? 0 : 1, ok: 'No te escondiste detrás del "nosotros".', bad: `Usaste más "nosotros" (${nos}) que "yo" (${yo}): no se ve tu aporte.` },
        { w: 1, v: setup <= 0.35 ? 1 : setup <= 0.5 ? 0.5 : 0, ok: 'Llegaste rápido a la acción.', bad: `Gastaste el ${Math.round(setup * 100)} % de la respuesta en el contexto antes de llegar a lo que hiciste.` },
        { w: 3, v: res.length ? (n ? 1 : 0.6) : 0, ok: `Cerraste con el resultado${n ? ' y datos' : ''}.`, bad: 'No dijiste el resultado ni qué aprendiste: es lo que más recuerda el entrevistador.' },
        { w: 1, v: d >= 50 && d <= 130 ? 1 : 0.4, ok: `Duraste ${Math.round(d)} s.`, bad: d < 50 ? `Duraste ${Math.round(d)} s: la respuesta quedó corta para un caso completo.` : `Duraste ${Math.round(d)} s: largo.` },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_conductual', value: crit.filter((c) => c.v >= 0.66).length, label: 'de 7 claves STAR' } }; },
  },
  t_incomoda: {
    name: 'Pregunta incómoda', trains: 'Entrevista', min: 1.5, needsWords: true, mode: 'improvisado', work: true,
    desc: 'Debilidades, por qué dejaste tu trabajo, cuánto quieres ganar… Respondes con calma, sin hablar mal de nadie, y llevas la respuesta a algo positivo.',
    build: ({ profile }) => { const Q = pick(INCOMODAS); const p = { who: 'La gerente que decide la contratación', sit: `Última parte de la entrevista para ${roleTxt(profile)}. Te va a hacer una pregunta difícil.`, goal: 'Responder con honestidad y seguridad, sin ponerte a la defensiva.', steps: ['Responde directo', 'Sé honesto, sin quejas', 'Llévalo a lo que aprendiste o aportas'] };
      return { ctxType: 'entrevista', topic: Q.q, qkind: Q.k, work: { ...p, says: [Q.q], judge: 'una gerente que decide la contratación', crit: Q.k === 'salario' ? 'Dar un rango o cifra concreta basada en el mercado y en lo que aportas, con seguridad, sin pedir disculpas ni dejarlo en "lo que ustedes digan".' : Q.k === 'salida' ? 'Respuesta honesta y breve, sin hablar mal del empleador anterior, enfocada en lo que buscas ahora.' : Q.k === 'debilidad' ? 'Una debilidad real (no un cliché como "soy perfeccionista"), qué haces para mejorarla y un ejemplo.' : 'Respuesta directa, segura, con un ejemplo o dato que la respalde y conectada con el puesto.' }, takes: [{ title: 'Pregunta difícil', html: brief(p) + say(Q.q), speakFirst: Q.q, seconds: 60, minSec: 10 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_incomoda', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const lat = a.words[0] ? a.words[0].s : 3; const neg = allOf(a, W.negativo); const pos = firstOf(a, W.positivo); const ap = L.clarity.apologies.length; const n = numbers(a);
      const cliche = firstOf(a, P('soy perfeccionista|soy muy perfeccionista|trabajo demasiado|soy demasiado exigente'));
      const crit = [
        { w: 2, v: lat <= 2.5 ? 1 : lat <= 4 ? 0.5 : 0, ok: `Empezaste a responder en ${lat.toFixed(1)} s, con calma.`, bad: `Tardaste ${lat.toFixed(1)} s en arrancar: repite la pregunta con tus palabras para ganar tiempo sin "eh".` },
        { w: 3, v: neg.length ? 0 : 1, ok: 'No hablaste mal de nadie.', bad: `Sonó a queja: «${neg[0] && neg[0].label}». En una entrevista eso pesa en contra.` },
        { w: 2, v: pos ? 1 : 0, ok: 'Llevaste la respuesta a lo positivo (lo que aprendiste o aportas).', bad: 'Faltó cerrar con lo que aprendiste, cómo mejoras o qué aportas.' },
        { w: 2, v: ap ? 0 : 1, ok: 'Sin disculpas ni justificaciones de más.', bad: `Pediste disculpas o te justificaste (${ap}).` },
      ];
      if (b.qkind === 'salario') crit.push({ w: 3, v: n ? 1 : 0, ok: 'Diste una cifra o rango concreto.', bad: 'No diste una cifra ni un rango: quien da el número primero, con base, suele negociar mejor.' });
      if (b.qkind === 'debilidad') crit.push({ w: 2, v: cliche ? 0 : 1, ok: 'Tu debilidad no fue un cliché.', bad: `«${cliche && cliche.label}» es un cliché: los entrevistadores lo oyen todos los días.` });
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_incomoda', value: +lat.toFixed(1), label: 's para empezar' } }; },
  },
  t_malanoticia: {
    name: 'Dar una mala noticia', trains: 'Noticias difíciles', min: 3, needsWords: true, mode: 'preparado', work: true,
    desc: 'Comunicas una decisión difícil a alguien de tu trabajo y luego respondes a su reacción. Se mide que la noticia llegue pronto y clara, con la razón, empatía real y próximos pasos, sin dar falsas esperanzas.',
    build: () => { const m = pick(MALAS); const p = { who: m.who, sit: m.sit, goal: 'Que entienda la noticia sin rodeos, sienta un trato respetuoso y sepa qué sigue.', steps: ['Aviso corto', 'La noticia clara (antes de 30 s)', 'La razón', 'Reconoce el impacto', 'Próximos pasos'] };
      return { ctxType: 'laboral', topic: m.sit, keys: P(m.keys), work: { ...p, says: [m.react], judge: 'una persona de recursos humanos con experiencia en conversaciones difíciles', crit: 'Aviso breve y luego la noticia en los primeros 20 a 30 segundos, sin rodeos largos ni humor; la razón con hechos; trato justo y respetuoso (es lo que más pesa en cómo se recibe); reconocer el impacto y dejar espacio (pausas); próximos pasos concretos; ante la reacción: escuchar, validar la emoción sin discutir, no minimizar, no culpar a otros ("son órdenes de arriba") y no dar falsas esperanzas.' },
        takes: [{ title: 'Da la noticia', html: brief(p) + '<p class="hint">Tómate unos segundos para pensar. Habla como si la persona estuviera frente a ti.</p>', seconds: 90, minSec: 20 }, { title: 'Responde a su reacción', html: brief({ who: m.who }) + say(m.react) + '<p class="hint">Escucha, valida lo que siente y mantén la decisión.</p>', speakFirst: m.react, seconds: 45, minSec: 10 }] }; },
    evaluate: ([r1, r2], b) => { const a = r1.a, c = r2 ? r2.a : null; if (!need(a)) return { score: 0, metric: { key: 't_malanoticia', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const t0 = a.words[0] ? a.words[0].s : 0; const nw = firstOf(a, b.keys || []); const tn = nw ? nw.t - t0 : null; const av = firstOf(a, W.aviso); const rz = firstOf(a, W.razon); const em = allOf(a, W.empatia); const ps = firstOf(a, W.pasos);
      const land = nw ? pausesAfter(a, nw.t, 8).length : 0; const minA = allOf(a, W.minimiza);
      const crit = [
        { w: 3, v: tn == null ? 0 : tn <= 30 ? 1 : tn <= 45 ? 0.5 : 0.2, ok: `Dijiste la noticia a los ${tn != null ? Math.round(tn) : '?'} s: sin rodeos.`, bad: tn == null ? 'No encontré la noticia dicha con claridad: di la decisión con palabras directas ("el proyecto se cancela").' : `La noticia llegó a los ${Math.round(tn)} s: demasiado preámbulo pone a la persona más ansiosa.` },
        { w: 1, v: av ? 1 : 0.4, ok: `Preparaste a la persona con un aviso corto («${av && av.label}»).`, bad: 'Faltó un aviso corto antes ("tengo una noticia difícil").' },
        { w: 2, v: rz ? 1 : 0, ok: 'Explicaste la razón.', bad: 'No explicaste la razón: sin hechos la decisión se siente injusta.' },
        { w: 2, v: em.length ? 1 : 0, ok: `Reconociste el impacto («${em[0] && em[0].label}»).`, bad: 'No reconociste cómo afecta a la persona ("sé que esto es difícil").' },
        { w: 1, v: land ? 1 : 0.3, ok: 'Hiciste una pausa después de la noticia para que la asimilara.', bad: 'No dejaste un silencio después de la noticia: dale a la persona un momento.' },
        { w: 2, v: ps ? 1 : 0, ok: 'Diste próximos pasos.', bad: 'Faltaron los próximos pasos: qué sigue y con qué apoyo cuenta.' },
        { w: 2, v: minA.length ? 0 : 1, ok: 'No minimizaste la noticia.', bad: `Minimizaste: «${minA[0] && minA[0].label}».` },
      ];
      const extra = [];
      if (c && c.hasWords && c.words.length >= 4) {
        const ce = allOf(c, W.empatia), cm = allOf(c, W.minimiza), cc = allOf(c, W.culpa), ch = allOf(c, W.esperanza), cl = firstOf(c, W.escucha), cp = firstOf(c, W.pasos);
        crit.push({ w: 2, v: ce.length || cl ? 1 : 0, ok: 'Ante su reacción, escuchaste y validaste lo que siente.', bad: 'Ante su reacción no validaste lo que siente ("entiendo que te moleste").' });
        crit.push({ w: 2, v: cm.length || cc.length ? 0 : 1, ok: 'No te defendiste ni culpaste a otros.', bad: `Te pusiste a la defensiva: «${(cm[0] || cc[0] || {}).label}».` });
        crit.push({ w: 2, v: ch.length ? 0 : 1, ok: 'Mantuviste la decisión sin dar falsas esperanzas.', bad: `Diste una falsa esperanza: «${ch[0] && ch[0].label}».` });
        crit.push({ w: 1, v: cp ? 1 : 0.5, ok: 'Cerraste con algo concreto.', bad: 'Cierra la respuesta con algo concreto (una reunión, un apoyo).' });
      } else extra.push('No pude medir tu respuesta a la reacción (la segunda parte quedó sin texto).');
      return { ...grade(crit, delivery(a, L, { wpm: [110, 160] }), extra), metric: { key: 't_malanoticia', value: tn != null ? Math.round(tn) : 99, label: 's hasta la noticia' } }; },
  },
  t_error: {
    name: 'Admitir un error', trains: 'Noticias difíciles', min: 1.5, needsWords: true, mode: 'preparado', work: true,
    desc: 'Le cuentas a tu jefe o a un cliente que te equivocaste. Lo que se espera: admitirlo de entrada, decir el impacto, lo que ya hiciste para corregirlo y cómo evitarás que se repita, sin excusas ni disculpas en exceso.',
    build: () => { const e = pick(ERRORES); const p = { who: e.who, sit: e.sit, goal: 'Que confíen en ti más después de esta conversación, no menos.', steps: ['Admítelo de entrada', 'El impacto', 'Lo que ya hiciste', 'Cómo evitarás que se repita'] };
      return { ctxType: 'laboral', topic: e.sit, work: { ...p, judge: 'un jefe exigente pero justo', crit: 'Asumir el error en la primera frase con "yo" (no "se cometió un error"), sin excusas ni culpar al sistema o a otros; una disculpa sincera, no cinco; impacto claro; lo que ya se hizo para arreglarlo y una medida concreta para que no se repita; tono sereno.' }, takes: [{ title: 'Cuéntalo', html: brief(p), seconds: 60, minSec: 15 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_error', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const t0 = a.words[0] ? a.words[0].s : 0; const ad = firstOf(a, W.admitir); const ex = allOf(a, W.excusa); const co = firstOf(a, W.corregi) || firstOf(a, W.pasos); const pv = firstOf(a, W.prevenir); const pd = allOf(a, W.perdon).length;
      const crit = [
        { w: 3, v: ad ? (ad.t - t0 <= 15 ? 1 : 0.6) : 0, ok: `Asumiste el error ${ad && ad.t - t0 <= 15 ? 'de entrada' : ''} («${ad && ad.label}»).`, bad: 'No dijiste claramente "me equivoqué" o "fue mi error".' },
        { w: 3, v: ex.length ? Math.max(0, 1 - ex.length * 0.5) : 1, ok: 'Sin excusas.', bad: `Sonó a excusa: «${ex[0] && ex[0].label}».` },
        { w: 2, v: co ? 1 : 0, ok: 'Dijiste qué hiciste o harás para corregirlo.', bad: 'Faltó qué hiciste o vas a hacer para corregirlo.' },
        { w: 2, v: pv ? 1 : 0, ok: 'Dijiste cómo evitarás que se repita.', bad: 'Faltó una medida concreta para que no se repita.' },
        { w: 1, v: pd >= 1 && pd <= 2 ? 1 : pd === 0 ? 0.5 : 0.2, ok: 'Una disculpa sincera, sin exagerar.', bad: pd === 0 ? 'No pediste disculpas: una sola y sincera ayuda.' : `Pediste disculpas ${pd} veces: con una basta; muchas restan seguridad.` },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_error', value: crit.filter((c) => c.v >= 0.66).length, label: 'de 5 claves' } }; },
  },
  t_reporte: {
    name: 'Reporte en una reunión', trains: 'Reuniones', min: 1.5, needsWords: true, mode: 'preparado', work: true,
    desc: 'Das el avance de un proyecto en un minuto. Lo que se espera en una reunión de trabajo: la conclusión en la primera frase, dos o tres datos, el riesgo y lo que necesitas de ellos.',
    build: () => { const x = pick(REPORTES); const p = { who: x.who, sit: x.sit, goal: 'Que en un minuto sepan cómo va, qué riesgo hay y qué necesitas.', steps: ['Conclusión primero', '2 o 3 datos', 'El riesgo', 'Lo que necesitas'] };
      return { ctxType: 'exposicion', topic: x.sit, work: { ...p, judge: 'una directora ocupada que tiene cinco minutos para todos los temas', crit: 'Lo importante primero (estado del proyecto en la primera frase), 2 o 3 datos concretos, riesgos con su plan, un pedido claro (decisión, recurso o ayuda) y nada de contar la historia completa; máximo un minuto.' }, takes: [{ title: 'Tu reporte', html: brief(p), seconds: 70, minSec: 15 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_reporte', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const t0 = a.words[0] ? a.words[0].s : 0; const es = firstOf(a, W.estado); const n = numbers(a); const ri = firstOf(a, W.riesgo); const pi = firstOf(a, W.pido); const d = a.talkDur;
      const crit = [
        { w: 3, v: es ? (es.t - t0 <= 10 ? 1 : 0.5) : 0, ok: `Diste el estado ${es && es.t - t0 <= 10 ? 'en la primera frase' : ''} («${es && es.label}»).`, bad: es ? `El estado llegó a los ${Math.round(es.t - t0)} s: en una reunión va primero.` : 'No dijiste de entrada cómo va el proyecto ("vamos una semana atrasados").' },
        { w: 2, v: Math.min(1, n / 2), ok: `Usaste ${n} datos.`, bad: 'Faltaron datos concretos (cifras, fechas).' },
        { w: 2, v: ri ? 1 : 0, ok: 'Mencionaste el riesgo o problema.', bad: 'No dijiste el riesgo: es lo que la gerencia más necesita saber.' },
        { w: 3, v: pi ? 1 : 0, ok: `Dijiste lo que necesitas («${pi && pi.label}»).`, bad: 'No pediste nada concreto: ¿qué decisión, recurso o ayuda necesitas?' },
        { w: 1, v: d <= 75 ? 1 : 0.3, ok: `Te tomaste ${Math.round(d)} s.`, bad: `Te tomaste ${Math.round(d)} s: pasa del minuto.` },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_reporte', value: crit.filter((c) => c.v >= 0.66).length, label: 'de 5 claves' } }; },
  },
  t_objecion: {
    name: 'Defender tu idea ante una objeción', trains: 'Reuniones', min: 1.5, needsWords: true, mode: 'improvisado', work: true,
    desc: 'Propusiste algo en una reunión y alguien lo ataca. Respondes reconociendo su punto, aportando algo nuevo (un dato, lo que cambió) y proponiendo un siguiente paso, sin ponerte a la defensiva.',
    build: () => { const o = pick(OBJECIONES); const p = { who: 'Un gerente con mucha influencia en la reunión', sit: `Acabas de proponer ${o.idea}. Él te responde frente a todos.`, goal: 'Que tu idea siga en pie sin pelear con él.', steps: ['Reconoce su punto', 'Lo nuevo o diferente', 'Propón un paso pequeño'] };
      return { ctxType: 'laboral', topic: o.idea, work: { ...p, says: [o.obj], judge: 'el resto de la reunión, que decide si apoya la idea', crit: 'Reconocer la preocupación sin ceder ni atacar, aportar un dato o lo que cambió desde entonces, proponer una prueba pequeña o un siguiente paso concreto, tono sereno y firme, breve.' }, takes: [{ title: 'Responde', html: brief(p) + say(o.obj), speakFirst: o.obj, seconds: 45, minSec: 10 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_objecion', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const rc = firstOf(a, W.reconoce); const nv = firstOf(a, W.novedad); const n = numbers(a); const pr = firstOf(a, W.propone); const pero = toks(a).slice(0, 4).includes('pero');
      const crit = [
        { w: 2, v: rc ? 1 : 0, ok: `Reconociste su punto («${rc && rc.label}»).`, bad: 'No reconociste su preocupación antes de responder.' },
        { w: 1, v: pero ? 0.3 : 1, ok: 'No arrancaste con "pero".', bad: 'Arrancaste con "pero": suena a que vas a pelear.' },
        { w: 3, v: nv || n ? 1 : 0, ok: 'Aportaste algo nuevo (un dato o lo que cambió).', bad: 'No aportaste nada nuevo: un dato o "lo diferente ahora es…".' },
        { w: 3, v: pr ? 1 : 0, ok: `Propusiste un paso concreto («${pr && pr.label}»).`, bad: 'Faltó proponer algo pequeño y concreto ("probemos un mes con un equipo").' },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_objecion', value: crit.filter((c) => c.v >= 0.66).length, label: 'de 4 claves' } }; },
  },
  t_decirno: {
    name: 'Decir que no', trains: 'Reuniones', min: 1.5, needsWords: true, mode: 'improvisado', work: true,
    desc: 'Te piden algo que no puedes asumir. Dices que no con claridad y respeto, das la razón corta y ofreces una alternativa, sin justificarte de más.',
    build: () => { const x = pick(PEDIDOS); const p = { who: x.who, sit: x.sit, goal: 'Decir que no sin dañar la relación, y que quede claro.', steps: ['Valida el pedido', 'El no, claro', 'Razón corta', 'Alternativa'] };
      return { ctxType: 'laboral', topic: x.ask, work: { ...p, says: [x.ask], judge: 'la persona que te pidió el favor', crit: 'Un "no" claro y temprano (no un "veré si puedo"), razón breve y verdadera ligada a prioridades, alternativa concreta (otra fecha, qué dejar de hacer, otra persona), sin disculpas excesivas ni explicaciones largas.' }, takes: [{ title: 'Responde', html: brief(p) + say(x.ask), speakFirst: x.ask, seconds: 45, minSec: 8 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_decirno', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const t0 = a.words[0] ? a.words[0].s : 0; const no = firstOf(a, W.no); const al = firstOf(a, W.alterna); const pd = allOf(a, W.perdon).length; const vague = firstOf(a, P('vere si puedo|voy a ver|dejame ver|tal vez pueda|a lo mejor puedo|lo intento|voy a intentar')); const d = a.talkDur;
      const crit = [
        { w: 3, v: no ? (no.t - t0 <= 20 ? 1 : 0.6) : 0, ok: `Dijiste que no con claridad («${no && no.label}»).`, bad: 'No dijiste un "no" claro: la otra persona puede salir pensando que sí.' },
        { w: 2, v: vague ? 0 : 1, ok: 'Sin "veré si puedo" que deje la puerta abierta.', bad: `«${vague && vague.label}» deja la puerta abierta: es un no disfrazado.` },
        { w: 3, v: al ? 1 : 0, ok: `Ofreciste una alternativa («${al && al.label}»).`, bad: 'No ofreciste alternativa (otra fecha, qué priorizar, otra persona).' },
        { w: 1, v: pd <= 1 ? 1 : 0.3, ok: 'Sin pedir perdón de más.', bad: `Pediste perdón ${pd} veces: no hiciste nada malo al decir que no.` },
        { w: 1, v: d <= 45 ? 1 : 0.4, ok: 'Breve, sin justificarte de más.', bad: 'Te extendiste: mientras más te justificas, más débil suena el no.' },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_decirno', value: crit.filter((c) => c.v >= 0.66).length, label: 'de 5 claves' } }; },
  },
  t_feedback: {
    name: 'Dar retroalimentación difícil', trains: 'Liderar', min: 3, needsWords: true, mode: 'preparado', work: true,
    desc: 'Le dices a alguien de tu equipo algo que debe cambiar y luego respondes a su defensa. Con el método SBI: situación concreta, el comportamiento, el impacto y un pedido claro, más una pregunta abierta, sin etiquetar a la persona.',
    build: () => { const f = pick(FEEDBACK); const p = { who: f.who, sit: f.sit, goal: 'Que entienda qué debe cambiar, por qué importa, y se comprometa.', steps: ['Situación concreta', 'Lo que hizo', 'El impacto', 'Tu pedido', 'Pregúntale su versión'] };
      return { ctxType: 'laboral', topic: f.sit, work: { ...p, says: [f.react], judge: 'una líder con experiencia en conversaciones de desempeño', crit: 'Método SBI (situación concreta con fecha, comportamiento observable, impacto en el trabajo), pedido claro y acordado, pregunta abierta para escuchar su versión; sin generalizar ("siempre", "nunca") ni etiquetar ("eres irresponsable"); ante la defensa: escuchar, no discutir, volver al hecho y al acuerdo.' },
        takes: [{ title: 'Dale la retroalimentación', html: brief(p), seconds: 90, minSec: 20 }, { title: 'Responde a su defensa', html: brief({ who: f.who }) + say(f.react) + '<p class="hint">Escucha, no discutas y vuelve al hecho y al acuerdo.</p>', speakFirst: f.react, seconds: 45, minSec: 10 }] }; },
    evaluate: ([r1, r2], b) => { const a = r1.a, c = r2 ? r2.a : null; if (!need(a)) return { score: 0, metric: { key: 't_feedback', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const sp = firstOf(a, W.especifico); const im = firstOf(a, W.impacto); const pi = firstOf(a, W.pido); const q = questions(a) || (firstOf(a, W.escucha) ? 1 : 0); const ge = allOf(a, W.generaliza);
      const crit = [
        { w: 2, v: sp ? 1 : 0, ok: `Fuiste concreto con la situación («${sp && sp.label}»).`, bad: 'Faltó una situación concreta (cuándo y dónde pasó).' },
        { w: 2, v: im ? 1 : 0, ok: 'Explicaste el impacto.', bad: 'No dijiste el impacto: por qué importa para el equipo o el cliente.' },
        { w: 3, v: pi ? 1 : 0, ok: `Hiciste un pedido claro («${pi && pi.label}»).`, bad: 'Faltó un pedido claro de lo que esperas de ahora en adelante.' },
        { w: 2, v: q ? 1 : 0, ok: 'Le preguntaste su versión.', bad: 'No le preguntaste su versión ("¿qué está pasando?").' },
        { w: 3, v: ge.length ? Math.max(0, 1 - ge.length * 0.4) : 1, ok: 'Sin generalizar ni etiquetar a la persona.', bad: `Generalizaste o etiquetaste: «${ge[0] && ge[0].label}». Habla del hecho, no de la persona.` },
      ];
      const extra = [];
      if (c && c.hasWords && c.words.length >= 4) {
        const ce = firstOf(c, W.reconoce) || firstOf(c, W.empatia); const cp = firstOf(c, W.pido) || firstOf(c, W.pasos) || firstOf(c, W.propone); const cg = allOf(c, W.generaliza);
        crit.push({ w: 2, v: ce ? 1 : 0, ok: 'Ante su defensa, la escuchaste.', bad: 'Ante su defensa no reconociste lo que dijo antes de responder.' });
        crit.push({ w: 2, v: cp ? 1 : 0, ok: 'Volviste al acuerdo concreto.', bad: 'No volviste al acuerdo: termina con qué va a cambiar.' });
        crit.push({ w: 1, v: cg.length ? 0 : 1, ok: 'No discutiste.', bad: `Entraste a discutir: «${cg[0] && cg[0].label}».` });
      } else extra.push('No pude medir tu respuesta a su defensa (la segunda parte quedó sin texto).');
      return { ...grade(crit, delivery(a, L, { wpm: [110, 165] }), extra), metric: { key: 't_feedback', value: crit.filter((x) => x.v >= 0.66).length, label: 'claves cumplidas' } }; },
  },
  t_cliente: {
    name: 'Cliente molesto', trains: 'Clientes', min: 2.5, needsWords: true, mode: 'improvisado', work: true,
    desc: 'Un cliente llama enojado. Lo escuchas, reconoces el problema, pides disculpas una vez y das una solución concreta con plazo. Luego responde a su desconfianza.',
    build: () => { const x = pick(CLIENTES); const p = { who: x.who, sit: 'Te llama molesto. Tú atiendes la cuenta.', goal: 'Que cuelgue con una solución concreta y con ganas de seguir con ustedes.', steps: ['Reconoce el problema', 'Una disculpa sincera', 'Solución con plazo', 'Seguimiento'] };
      return { ctxType: 'laboral', topic: x.say, work: { ...p, says: [x.say, x.react], judge: 'un cliente exigente', crit: 'Escuchar y reconocer el problema con sus palabras, una disculpa sincera (no varias), sin culpar a terceros, solución concreta con fecha o plazo y quién se encarga, seguimiento; trato de usted y tono calmado; no prometer lo que no se puede cumplir ("nunca más").' },
        takes: [{ title: 'Atiende al cliente', html: brief(p) + say(x.say), speakFirst: x.say, seconds: 60, minSec: 12 }, { title: 'Responde a su desconfianza', html: brief({ who: x.who }) + say(x.react), speakFirst: x.react, seconds: 40, minSec: 8 }] }; },
    evaluate: ([r1, r2], b) => { const a = r1.a, c = r2 ? r2.a : null; if (!need(a)) return { score: 0, metric: { key: 't_cliente', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const em = firstOf(a, W.empatia) || firstOf(a, W.reconoce); const pd = allOf(a, W.perdon).length; const cu = allOf(a, W.culpa).concat(allOf(a, P('el transportador|la transportadora|el proveedor|el sistema se'))); const so = firstOf(a, W.solucion); const us = allOf(a, W.usted).length; const pr = allOf(a, W.promesa);
      const crit = [
        { w: 2, v: em ? 1 : 0, ok: 'Reconociste el problema.', bad: 'No reconociste el problema antes de explicar ("entiendo, es la tercera vez").' },
        { w: 1, v: pd >= 1 && pd <= 2 ? 1 : pd === 0 ? 0.3 : 0.4, ok: 'Una disculpa sincera.', bad: pd === 0 ? 'No pediste disculpas.' : `Pediste disculpas ${pd} veces: con una basta.` },
        { w: 2, v: cu.length ? 0 : 1, ok: 'No culpaste a terceros.', bad: `Culpaste a otros («${cu[0] && cu[0].label}»): al cliente no le importa de quién fue la culpa.` },
        { w: 3, v: so ? 1 : 0, ok: `Diste una solución con plazo («${so && so.label}»).`, bad: 'No diste una solución concreta con fecha o plazo.' },
        { w: 1, v: us ? 1 : 0.4, ok: 'Trato respetuoso (usted).', bad: 'Con un cliente molesto conviene el usted.' },
        { w: 1, v: pr.length ? 0 : 1, ok: 'No prometiste lo imposible.', bad: `«${pr[0] && pr[0].label}» es una promesa que nadie puede cumplir.` },
      ];
      const extra = [];
      if (c && c.hasWords && c.words.length >= 4) { const cs = firstOf(c, W.solucion); const cn = numbers(c); crit.push({ w: 2, v: cs || cn ? 1 : 0, ok: 'Ante su desconfianza, respondiste con hechos concretos.', bad: 'Ante su desconfianza solo diste palabras: dale algo verificable (fecha, nombre, qué cambia).' }); }
      else extra.push('No pude medir tu segunda respuesta.');
      return { ...grade(crit, delivery(a, L, { wpm: [110, 160] }), extra), metric: { key: 't_cliente', value: crit.filter((x) => x.v >= 0.66).length, label: 'claves cumplidas' } }; },
  },
  t_aumento: {
    name: 'Pedir un aumento', trains: 'Negociación', min: 1.5, needsWords: true, mode: 'preparado', work: true,
    desc: 'Le pides a tu jefe un aumento o un ascenso. Lo que funciona: logros con datos, una cifra concreta, pedirlo directo y callar después de pedirlo. Sin "si se puede" ni disculpas.',
    build: ({ profile }) => { const p = { who: 'Tu jefe, en una reunión que pediste', sit: `Llevas más de un año en ${profile && profile.role ? `tu puesto de ${profile.role}` : 'tu puesto'}, tus responsabilidades crecieron y tu salario no ha cambiado. Puedes inventar los datos.`, goal: 'Pedir un aumento concreto y que tu jefe se lleve tus argumentos.', steps: ['Tus logros con datos', 'Lo que aportas hoy', 'La cifra que pides', 'Cállate y escucha'] };
      return { ctxType: 'laboral', topic: 'pedir un aumento de salario', work: { ...p, judge: 'un jefe que tiene que justificar el aumento ante su propio jefe', crit: 'Argumentos basados en logros y aporte medible (no en necesidades personales), una cifra o porcentaje concreto, pedirlo de forma directa y segura, sin disculpas ni frases que debiliten ("si se puede", "solo quería"), y terminar con el pedido y silencio, no rellenando.' }, takes: [{ title: 'Pide el aumento', html: brief(p), seconds: 75, minSec: 15 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_aumento', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const lo = allOf(a, W.logro); const n = numbers(a); const pi = firstOf(a, W.pido) || firstOf(a, P('pido un aumento|quiero un aumento|un aumento de|un ajuste de|ajuste salarial')); const de = allOf(a, W.debil); const pers = firstOf(a, P('necesito pagar|tengo deudas|mis gastos|me hace falta la plata|necesito la plata|el arriendo'));
      const crit = [
        { w: 3, v: lo.length ? Math.min(1, lo.length / 2) : 0, ok: `Hablaste de tus logros (${lo.length}).`, bad: 'No mencionaste logros concretos: el aumento se gana con lo que aportas.' },
        { w: 2, v: Math.min(1, n / 2), ok: `Usaste ${n} datos o cifras.`, bad: 'Faltaron cifras (resultados, porcentaje que pides).' },
        { w: 3, v: pi ? 1 : 0, ok: `Pediste de forma directa («${pi && pi.label}»).`, bad: 'No pediste el aumento de forma directa.' },
        { w: 2, v: de.length ? 0 : 1, ok: 'Sin frases que debiliten el pedido.', bad: `Debilitaste el pedido: «${de[0] && de[0].label}».` },
        { w: 1, v: pers ? 0.2 : 1, ok: 'Argumentaste con tu aporte, no con tus gastos.', bad: 'Usaste tus necesidades personales como argumento: pesa más lo que aportas.' },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_aumento', value: crit.filter((x) => x.v >= 0.66).length, label: 'de 5 claves' } }; },
  },
  t_propuesta: {
    name: 'Proponer una idea a la gerencia', trains: 'Propuestas', min: 2, needsWords: true, mode: 'preparado', work: true,
    desc: 'Tienes 90 segundos frente a la gerencia para que aprueben tu propuesta: el problema con un dato, tu propuesta, el beneficio en cifras, lo que cuesta y la decisión que pides.',
    build: () => { const x = pick(PROPUESTAS); const p = { who: 'La gerencia (tres directivos con poco tiempo)', sit: `Quieres ${x}. Puedes inventar los datos que necesites.`, goal: 'Salir con una decisión o un siguiente paso aprobado.', steps: ['Problema con un dato', 'Tu propuesta', 'Beneficio en cifras', 'Costo', 'La decisión que pides'] };
      return { ctxType: 'venta', topic: x, work: { ...p, judge: 'un comité de gerencia', crit: 'Problema cuantificado al inicio, propuesta en una frase, beneficio en cifras (dinero, tiempo, clientes), costo o recursos y riesgos, y cierre con una decisión concreta pedida; máximo 90 segundos, sin rodeos.' }, takes: [{ title: 'Tu propuesta', html: brief(p), seconds: 90, minSec: 20 }] }; },
    evaluate: ([r], b) => { const a = r.a; if (!need(a)) return { score: 0, metric: { key: 't_propuesta', value: 0, label: '' }, lines: [noWords] }; const L = analyzeLanguage(a, ctxOf(b));
      const pb = firstOf(a, W.riesgo) || firstOf(a, P('hoy tenemos|actualmente|el problema|estamos perdiendo|perdemos|nos cuesta')); const pr = firstOf(a, W.propone); const be = firstOf(a, W.beneficio); const n = numbers(a); const co = firstOf(a, P('cuesta|costaria|el costo|la inversion|invertir|el presupuesto|vale|valdria')); const de = firstOf(a, W.decision) || firstOf(a, W.pido); const d = a.talkDur;
      const crit = [
        { w: 2, v: pb ? 1 : 0, ok: 'Planteaste el problema.', bad: 'No planteaste el problema que resuelves.' },
        { w: 2, v: pr ? 1 : 0, ok: 'Tu propuesta quedó clara.', bad: 'No se oyó tu propuesta en una frase ("propongo…").' },
        { w: 2, v: be && n ? 1 : be || n ? 0.5 : 0, ok: 'Diste el beneficio con cifras.', bad: 'Faltó el beneficio en cifras.' },
        { w: 1, v: co ? 1 : 0, ok: 'Dijiste cuánto cuesta.', bad: 'No dijiste cuánto cuesta: es lo primero que te van a preguntar.' },
        { w: 3, v: de ? 1 : 0, ok: `Pediste una decisión («${de && de.label}»).`, bad: 'No pediste una decisión concreta al final.' },
        { w: 1, v: d <= 95 ? 1 : 0.3, ok: `Duraste ${Math.round(d)} s.`, bad: `Duraste ${Math.round(d)} s: te pasaste de los 90 s.` },
      ];
      return { ...grade(crit, delivery(a, L)), metric: { key: 't_propuesta', value: crit.filter((x) => x.v >= 0.66).length, label: 'de 6 claves' } }; },
  },
};
export const WORK_IDS = Object.keys(WORK);
