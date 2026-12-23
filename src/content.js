// Material de práctica. Todo escrito para esta app (los trabalenguas son tradicionales).

export const TEMAS = [
  'El mejor consejo que te han dado', 'Una comida que todos deberían probar', 'Si pudieras cambiar una regla del colegio', 'Tu película favorita sin contar el final',
  'Por qué vale la pena aprender otro idioma', 'Un lugar del mundo que quieres conocer', 'Qué harías con un día libre sin celular', 'El deporte más difícil de todos',
  'Cómo convencerías a alguien de leer más', 'Lo mejor y lo peor de las redes sociales', 'Un invento que cambió el mundo', 'Qué aprendiste de un error',
  'La música que te acompaña al estudiar', 'Cómo sería tu ciudad ideal', 'Por qué los videojuegos pueden enseñar', 'Un talento que te gustaría tener',
  'Qué significa ser un buen amigo', 'Explica tu pasatiempo a alguien que no lo conoce', 'Cómo organizarías una fiesta sorpresa', 'Qué le dirías a tu yo de hace cinco años',
  'El animal que serías y por qué', 'Ventajas de levantarse temprano', 'Cómo te preparas para un examen difícil', 'Una tradición de tu familia',
  'Qué harías si fueras rector por un día', 'Por qué el trabajo en equipo es difícil', 'Una canción que te cambia el ánimo', 'El mejor momento de este año',
  'Cómo explicarías internet a alguien de hace cien años', 'Qué hace buena a una clase', 'Debería haber tareas los fines de semana', 'La inteligencia artificial en el colegio',
  'Un personaje que admiras', 'Cómo ahorrar para algo que quieres', 'Qué te pone nervioso al hablar en público', 'El clima perfecto',
  'Cómo sería el mundo sin dinero', 'Defiende tu comida rápida favorita', 'Por qué perder también enseña', 'Lo que más te gusta de tu ciudad',
  'Un libro, serie o anime que recomendarías', 'Qué cambiarías del fútbol', 'El trabajo de tus sueños', 'Cómo calmarte antes de algo importante',
  'Qué es más importante: talento o disciplina', 'Una app que debería existir', 'Cómo sería vivir en la Luna', 'El peor regalo que has recibido',
  'Por qué es bueno equivocarse en voz alta', 'Explica cómo se hace tu plato favorito', 'Qué harías con un millón de pesos', 'Una costumbre que quieres dejar',
  'Las batallas de freestyle: arte o competencia', 'Cómo motivar a un equipo que va perdiendo', 'El mejor profesor que has tenido', 'Qué opinas de los uniformes',
  'Cuenta un viaje inolvidable', 'Cómo sería un día perfecto', 'Por qué hay que cuidar el agua', 'Si pudieras cenar con alguien famoso',
];

// Trabalenguas tradicionales, de fáciles a difíciles.
export const TRABALENGUAS = [
  'Tres tristes tigres tragaban trigo en un trigal.',
  'Pablito clavó un clavito. ¿Qué clavito clavó Pablito?',
  'El perro de San Roque no tiene rabo porque Ramón Rodríguez se lo ha robado.',
  'Como poco coco como, poco coco compro.',
  'Pepe Pecas pica papas con un pico, con un pico pica papas Pepe Pecas.',
  'Erre con erre cigarro, erre con erre barril, rápido ruedan los carros cargados de azúcar del ferrocarril.',
  'Me han dicho que has dicho un dicho que han dicho que he dicho yo.',
  'Si Pancha plancha con cuatro planchas, ¿con cuántas planchas plancha Pancha?',
  'Compadre, cómprame un coco. Compadre, coco no compro, que el que poco coco come poco coco compra.',
  'Cuando cuentes cuentos, cuenta cuántos cuentos cuentas.',
  'El cielo está enladrillado, ¿quién lo desenladrillará? El desenladrillador que lo desenladrille, buen desenladrillador será.',
  'Hay chicas chachareras que chacharean con chicos chacareros.',
  'Juan junta juncos junto a la zanja.',
  'Paco Peco, chico rico, insultaba como un loco a su tío Federico.',
  'La bruja Maruja prepara un brebaje con burbujas de agua, de ajo y de ajenjo.',
  'Treinta y tres tramos de troncos trozaron tres tristes trozadores de troncos.',
  'Parra tenía una perra y Guerra tenía una parra. La perra de Parra subió a la parra de Guerra.',
  'Un tigre, dos tigres, tres tigres trigaban en un trigal.',
  'Poquito a poquito Paquito empaca poquitas copitas en este paquetito.',
  'El hipopótamo Hipo está con hipo. ¿Quién le quita el hipo al hipopótamo Hipo?',
];

// Misma frase, cuatro intenciones: pregunta, afirmación, entusiasmo y seriedad.
export const FRASES_INTENCION = [
  'Mañana empezamos a las siete', 'Ya terminé el proyecto', 'Vamos a ganar este partido', 'Hoy no hay clase',
  'Me escogieron para hablar', 'El examen fue más fácil de lo que pensaba', 'Esto lo hice yo solo', 'Nos vamos de viaje en diciembre',
  'Llegaste justo a tiempo', 'La respuesta era la tercera', 'Mañana te lo explico', 'Esto cambia todo',
  'Ese es el mejor gol del año', 'Tenemos que hablar', 'Lo logramos', 'No era tan difícil',
];
export const INTENCIONES = [
  { id: 'pregunta', label: 'Como pregunta', hint: 'Que termine subiendo.' },
  { id: 'afirmacion', label: 'Como afirmación segura', hint: 'Que termine bajando, firme.' },
  { id: 'entusiasmo', label: 'Con entusiasmo', hint: 'Más tono y más energía.' },
  { id: 'seriedad', label: 'Con seriedad', hint: 'Más grave, más lento y parejo.' },
];

// Textos con pausas marcadas: "/" pausa corta, "//" pausa larga.
export const TEXTOS_PAUSAS = [
  'Todos tenemos miedo de hablar en público. // La diferencia / está en qué hacemos con ese miedo. // Algunos lo esconden. / Otros / lo usan como energía.',
  'Hace un año / no podía terminar una frase sin decir "este". // Hoy / me escucho / y no lo puedo creer. // Practicar un poco cada día / lo cambió todo.',
  'El agua es el recurso más valioso que tenemos. // Sin embargo, / la desperdiciamos / como si nunca se fuera a acabar. // Cuidarla / empieza en casa.',
  'Un buen equipo no es el que nunca pierde. // Es el que sabe levantarse, / hablar claro / y volver a intentarlo. // Eso / es lo que nos hace fuertes.',
  'Cuando era niño, / quería ser futbolista. // Después, / quise ser científico. // Hoy entiendo / que no tengo que escoger / una sola cosa.',
  'La tecnología nos acerca. // Pero también / nos puede alejar / de quien está sentado al lado. // El reto / es saber cuándo soltar el celular.',
  'Les voy a contar tres cosas. // La primera: / por qué empecé. // La segunda: / qué aprendí. // Y la tercera: / qué haría distinto.',
  'Muchos creen que hablar bien es un talento. // No lo es. // Es una habilidad, / y como toda habilidad, / se entrena.',
];

// Textos con la palabra clave de cada frase en MAYÚSCULAS: esa palabra debe sobresalir.
export const TEXTOS_CLAVE = [
  'No es lo que dices, es CÓMO lo dices. La voz puede convencer más que las PALABRAS. Por eso vale la pena ENTRENARLA.',
  'El secreto no es la suerte. Es la CONSTANCIA. Quien practica un poco CADA día llega más lejos que quien practica mucho UNA vez.',
  'Hoy no vengo a pedirles nada. Vengo a INVITARLOS. Este proyecto necesita su TIEMPO, no su dinero.',
  'Ganamos el torneo, pero lo MEJOR no fue la copa. Lo mejor fue el CAMINO. Y ese camino lo hicimos JUNTOS.',
  'Leer no es una obligación. Es una PUERTA. Cada libro te lleva a un lugar donde NUNCA has estado.',
  'El error no es caerse. El error es quedarse en el SUELO. Levantarse es una DECISIÓN.',
];

// Lecturas para medir ritmo y comparar con lo que dijiste.
export const LECTURAS = [
  'Buenos días a todos. Hoy quiero hablarles de algo que, aunque parece sencillo, puede marcar una gran diferencia en nuestras vidas: la perseverancia. Muchas veces comenzamos algo con entusiasmo, pero cuando aparecen las dificultades, pensamos en rendirnos.',
  'La primera vez que me subí a un escenario, me temblaban las manos. Olvidé la mitad de lo que iba a decir y hablé tan rápido que nadie entendió. Pero algo pasó ese día: descubrí que podía sobrevivir a mi propio miedo.',
  'Imaginen una ciudad donde cada techo tiene un jardín. Donde el agua de lluvia se guarda y se usa. Donde caminar es más fácil que tomar un carro. Esa ciudad no es un sueño: ya existe en varias partes del mundo, y podría empezar en la nuestra.',
  'El cerebro aprende mejor en sesiones cortas y frecuentes que en una sola sesión larga. Por eso, diez minutos de práctica diaria valen más que dos horas una vez a la semana. La clave no es la intensidad, sino la constancia.',
  'Cuando hablamos, no solo transmitimos palabras. También transmitimos emociones, seguridad y confianza. Una misma frase puede sonar como una pregunta, una orden o una invitación, dependiendo de cómo la digamos.',
  'Hay una diferencia entre oír y escuchar. Oír es recibir sonidos. Escuchar es prestar atención, entender y responder. Los mejores oradores no son los que más hablan, sino los que mejor escuchan a su público.',
];

// Palabras al azar para improvisar (como en el freestyle con palabras).
export const PALABRAS = ('ventana reloj montaña cohete abuela lluvia espejo guitarra semáforo dragón playa tiza mochila volcán bicicleta café pirata estrella puente nube ' +
  'tormenta faro llave sombra brújula ascensor mariposa cometa castillo selva mapa robot linterna desierto tren carta jardín trueno huella máscara ' +
  'océano helado cámara isla torre bosque teléfono sueño balón escalera fuego hielo vela barco piano arena laberinto pincel corona tambor ' +
  'semilla cuaderno ciudad satélite raíz camino invierno tesoro reloj ventilador bufanda canoa vidrio cueva relámpago azúcar circo museo ' +
  'nave abrazo silencio pared moneda radio estación tortuga planeta pluma columpio manzana perro trofeo ola granja escenario medalla cohete').split(' ');

// Preguntas para la simulación (la app las lee en voz alta).
export const PREGUNTAS = {
  entrevista: ['Cuéntame de ti en un minuto.', '¿Cuál es tu mayor fortaleza?', '¿Qué es lo que más te cuesta y cómo lo manejas?', 'Cuéntame de una vez que trabajaste en equipo.', '¿Por qué deberíamos escogerte a ti?', '¿Dónde te ves en cinco años?', 'Cuéntame de un problema que resolviste.', '¿Qué haces cuando no estás de acuerdo con alguien?', '¿Qué aprendiste de tu último error?', '¿Qué te motiva?'],
  exposicion: ['¿Por qué escogiste este tema?', '¿Cuál es la idea más importante de tu presentación?', '¿De dónde sacaste esa información?', '¿Qué pasaría si estuvieras equivocado?', '¿Cómo se aplica esto en la vida real?', 'Explícalo como si yo tuviera diez años.', '¿Qué fue lo más difícil de preparar?', '¿Qué le dirías a alguien que no está de acuerdo?', 'Resume tu presentación en tres frases.', '¿Qué harías con más tiempo?'],
  opinion: ['¿Deberían prohibir los celulares en clase?', '¿Es mejor estudiar solo o en grupo?', '¿Los videojuegos son una pérdida de tiempo?', '¿Debería ser obligatorio aprender inglés?', '¿Las redes sociales nos hacen más felices?', '¿Es justo que los famosos ganen tanto?', '¿La inteligencia artificial nos va a quitar el trabajo?', '¿Es mejor vivir en la ciudad o en el campo?', '¿Hay que dejar las tareas?', '¿El dinero da la felicidad?'],
  cotidiano: ['Explícale a un amigo cómo llegar a tu casa.', 'Convence a tu familia de ir a un sitio que te gusta.', 'Disculpate con alguien por llegar tarde.', 'Pide un favor difícil a un profesor.', 'Recomienda una serie a alguien que no ve series.', 'Cuéntale a alguien una buena noticia.', 'Explica por qué no pudiste entregar un trabajo.', 'Presenta a un amigo ante tu familia.', 'Da instrucciones para un juego que inventes.', 'Defiende a un compañero frente al grupo.'],
};
export const PREP = [
  { k: 'Idea', s: 15, hint: 'Di tu idea en una frase.' },
  { k: 'Razón', s: 15, hint: '¿Por qué lo piensas?' },
  { k: 'Ejemplo', s: 20, hint: 'Un caso real o una historia corta.' },
  { k: 'Cierre', s: 10, hint: 'Repite tu idea con otras palabras.' },
];
// Para los ejercicios de lenguaje y estructura
export const SITUACIONES = [
  { s: 'Pedir que te cambien la fecha de una entrega', a: 'a un amigo de clase', b: 'al rector del colegio' },
  { s: 'Contar que llegaste tarde', a: 'a tu mejor amigo', b: 'a tu jefe en una entrevista de trabajo' },
  { s: 'Recomendar una película', a: 'a tu primo', b: 'a un jurado de un concurso de cine' },
  { s: 'Quejarte porque el internet no sirve', a: 'a tu familia', b: 'al servicio al cliente de la empresa' },
  { s: 'Pedir apoyo para un proyecto', a: 'a tus amigos', b: 'a un posible patrocinador' },
  { s: 'Explicar por qué perdió tu equipo', a: 'a tus compañeros de equipo', b: 'a un periodista deportivo' },
  { s: 'Invitar a un evento del colegio', a: 'por un audio a tu grupo de amigos', b: 'en el discurso de apertura ante los padres' },
];
export const PROMPTS_CONCRETOS = ['Explica paso a paso cómo se prepara tu comida favorita', 'Describe tu cuarto a alguien que nunca lo ha visto', 'Explica cómo llegar de tu casa a tu colegio',
  'Explica las reglas de tu deporte o juego favorito', 'Describe a la persona que más admiras sin decir su nombre', 'Explica cómo funciona una app que uses todos los días',
  'Cuenta exactamente qué hiciste ayer desde que te levantaste', 'Explica cómo cuidar una planta o una mascota'];
export const POSTURAS = ['Los celulares deberían prohibirse en clase', 'Las tareas no sirven para aprender', 'El fútbol debería tener más tecnología arbitral', 'Es mejor estudiar en grupo que solo',
  'La inteligencia artificial debería usarse en los exámenes', 'Los uniformes escolares deberían eliminarse', 'Viajar enseña más que estudiar', 'Las redes sociales hacen más mal que bien',
  'Los videojuegos son un deporte', 'Es mejor vivir en el campo que en la ciudad'];
export const CONECTORES_GUIA = [['Sumar', 'además, también'], ['Contrastar', 'sin embargo, aunque'], ['Causa', 'porque, ya que'], ['Consecuencia', 'por eso, por lo tanto'], ['Ordenar', 'primero, luego, finalmente'], ['Ejemplo', 'por ejemplo, es decir'], ['Concluir', 'en conclusión, en resumen']];
export const PALABRAS_COMUNES = ['cosa', 'muy', 'hacer', 'importante', 'bueno', 'entonces', 'gente', 'tema', 'algo'];

export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
