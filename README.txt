EFFI AHT (v0.1.0) - botón «AHT» en la consola de Effichat.
- Lee la hora de los mensajes del chat abierto (formato 2026-11-25 12:10 PM) y guarda el último mensaje de cada chat que se abre.
- Cuando un chat lleva más de 15 minutos sin interacción, el botón parpadea en amarillo y muestra el número de chats.
- Al abrir el botón: lista de chats con tiempo sin interacción, quién escribió último y la sugerencia:
  * Último mensaje nuestro con «¿sigues en línea?» / «¿te puedo ayudar en algo más?» => sugerencia: cerrar el chat.
  * Último mensaje nuestro (pregunta o dato) => sugerencia: preguntarle si sigue en línea o si lo puedes ayudar en algo más.
  * Último mensaje del cliente sin responder => aviso en rojo.
- Chats con último mensaje de hace más de 2 horas se ignoran. «Ignorar» oculta ese chat hasta que haya un mensaje nuevo.
- «Copiar diagnóstico» copia información técnica para ajustar la lectura si algo no se detecta.
Instalación: chrome://extensions > Modo desarrollador > Cargar descomprimida (carpeta con manifest.json). Recarga Effichat con F5.

v0.1.1: se quita el límite de 2 horas: alerta todo chat que siga en la lista de la izquierda con más de 2 min desde el último mensaje (se muestra en d/h/min). Se amplía la detección de «te puedo ayudar en algo adicional».

v0.1.2: cada mensaje nuevo que se envía/recibe con el chat abierto se guarda con su hora exacta; los chats que no se vuelven a abrir se evalúan con esa hora guardada. «Ignorar» sigue valiendo hasta el siguiente mensaje.

v0.1.3: usa el globo de mensajes sin leer de la lista de chats: si un chat pasa a tener mensajes sin leer, el último mensaje se interpreta como del cliente y el tiempo se cuenta desde que apareció la notificación (aunque no abras el chat).

v0.1.4: el chat abierto en pantalla no se muestra en la alerta ni hace parpadear el botón; se corrige el texto del último mensaje cuando es audio/imagen.

v0.1.5: la tarjeta muestra «Nombre - ID» (ID detectado en el chat con el mismo proceso de la extensión de CRM; incluye botón Copiar ID) y la sugerencia se ve más grande.

v0.1.6: título «Nombre - ID EFFI 12345»; se quita el botón Copiar ID.

v0.1.7: diseño uniforme de la tarjeta (encabezado con tiempo, secciones «Último mensaje» y «Sugerencia» con etiquetas, botones en cuadrícula de igual tamaño).

v0.1.8: cada chat sin interacción parpadea en amarillo también en la lista de chats de la izquierda (el chat abierto no).

v0.1.9: el parpadeo del botón y de los chats usa un solo reloj, por lo que se encienden y apagan al mismo tiempo.

v0.2.0: el tiempo sin interacción se calcula con la hora del último mensaje que muestra la lista de chats (columna derecha de cada fila, p. ej. «1:17 p. m.»), para todos los chats sin abrirlos. Si la hora de una fila cambia y no hay globo de sin leer, se interpreta que el último mensaje es nuestro; con globo, del cliente. Tono de notificación (sintetizado, similar al de WhatsApp) cuando entra un chat nuevo a la lista; se puede silenciar o probar desde el panel.

v0.2.1: fila del chat parpadeando en degradado amarillo→blanco. Sonidos personalizados: coloca en la carpeta de la extensión sound_newchat.mp3 (chat nuevo) y sound_message.mp3 (mensaje nuevo; se reproducen sus primeros 2 s). Si no existen, se usan tonos sintetizados.

v0.2.2: fila del chat con degradado azul→blanco y contorno más grueso (6 px + halo).

v0.2.3: el recuadro del chat parpadeando es más grande (se expande ~3.5% de ancho y 14% de alto mientras está encendido).

v0.2.4: azul más claro y parpadeo continuo de los chats hasta que se abran: se reaplica cada 0,6 s si Effichat vuelve a dibujar la lista (antes podía perderse hasta 5 s) y ya no se quita/pone en cada actualización.

v0.2.5: recuadro más extendido (+6% ancho, +20% alto), azul más claro y recuadro interior en blanco.

v0.3.0: guion de atención. Alerta a los 15 minutos desde la hora del último mensaje. Sugerencias según el último mensaje:
 - Despedida enviada => puedes cerrar el chat.
 - Bienvenida sin respuesta => preguntar si sigue en línea. - Pedido de ID sin respuesta => recordar el ID y preguntar si sigue en línea.
 - Respuesta/solución nuestra => mensaje de alerta «¿La respuesta o solución que te proporcioné fue útil?».
 - Alerta sin respuesta => «¿Sigues en línea?». - «Sigues en línea / algo más» sin respuesta => mensaje de despedida.
 - Cliente dice que sí fue útil => «¿Te puedo ayudar en algo más?». - Cliente dice que no necesita más => despedida.

v0.3.1: el chat abierto también genera alerta (a los 15 min del último mensaje) y se usa la hora de la lista cuando la hora del globo viene con fecha errónea (p. ej. 2026-10-30).

v0.4.0: configuración de sonidos (se muestra cuando ningún chat está pendiente, o con el botón ⚙ Configurar sonidos): cada persona elige el tono de «chat nuevo» y de «mensaje nuevo», controla el volumen y puede agregar su propio audio (máx. 1.5 MB, guardado solo en su navegador). Los tonos incluidos van en la carpeta sounds/ y se listan en sounds.json: [{"name":"Nombre","file":"archivo.mp3"}].

v0.4.1: se agregan 20 tonos a la lista (carpeta sounds/ y sounds.json).


v0.5.0 (DEV): modo leads (COM_INS_07), apagado por defecto: se activa en ⚙ Configurar > «Modo leads». Con el modo apagado la extensión funciona igual que la v0.4.1.
 - Chat nuevo en la lista con mensajes sin leer => empieza el reloj de primera respuesta (aviso a los 10 min, vencido a los 15 min). Se detiene cuando se envía el primer mensaje nuestro (un mensaje de bienvenida automático no cuenta).
 - Tarjeta «Lead nuevo» con «Copiar saludo 1» y «Copiar saludo 2» (textos del instructivo; [nombre] sale del chat y [tu nombre] de la configuración).
 - Archivos nuevos: lead.js (lógica del modo leads). Claves de almacenamiento nuevas: effiAhtLeads y effiAhtLeadCfg; las existentes no cambian.
 - Pendiente de confirmar: cómo reconocer un lead de pauta en Effichat y dónde aparece el ID de Meta; por ahora el reloj aplica a todo chat nuevo con mensajes sin leer.

v0.5.1 (DEV): nombre del ejecutivo automático e «Insertar saludo» (modo leads).
 - El nombre se lee de Effichat (Ajustes > Información personal > NOMBRE) cuando esa pantalla está abierta y se recuerda. Lo escrito a mano en ⚙ Configurar tiene prioridad. Opciones: solo el primer nombre (por defecto) o nombre completo; el formato se normaliza (IVAN PEREZ -> Ivan Perez).
 - Tarjeta «Lead nuevo»: botón «Insertar saludo N» (por defecto el saludo 1; configurable) que escribe el saludo en la caja del chat. NUNCA envía: el ejecutivo revisa y pulsa Enviar. Solo escribe si el chat abierto es el del lead y la caja está vacía; si el chat es otro, lo abre primero. «Copiar saludo 1/2» sigue disponible.
 - Configuración nueva: nameMode, greeting y agentDetected (dentro de effiAhtLeadCfg).
 - Pendiente de confirmar en Effichat real: que la caja de mensaje se reconozca y conserve los saltos de línea (si es un campo de una sola línea, el saludo se inserta en un solo renglón).

v0.5.2 (DEV): panel fijo a lo alto de la pantalla. Botón 📌 en el encabezado del panel: lo fija junto al borde derecho, ocupando todo el alto, abierto de forma permanente (no se cierra con un clic fuera ni con Escape) y desplazando la página hacia la izquierda para no tapar el chat. Se recuerda entre sesiones (effiAhtUi). Por defecto sigue flotante como antes; con 📌 de nuevo se suelta. Pendiente de confirmar en Effichat real que la página se desplaza sin romper su diseño.

v0.5.3 (DEV): se quita el error «Running the JavaScript URL violates the following Content Security Policy» que Chrome anotaba al usar «Ir al chat» o «Insertar saludo». Las filas de la lista de Effichat son enlaces javascript: que su política de seguridad bloquea; ahora el clic se hace quitando el href solo durante el clic síncrono (y restaurándolo enseguida), sin tocar los eventos de la página. El comportamiento (abrir el chat) no cambia.

v0.5.4 (DEV): pantalla de configuración del modo leads más clara. Muestra siempre el «Nombre detectado en Effichat» (o avisa que aún no se detecta), el campo manual pasa a «Escribir otro nombre (opcional)» y, si hay un nombre escrito a mano, aparece el botón «Usar el nombre detectado» que lo borra. La nota indica de dónde sale el nombre del saludo (escrito a mano o tomado de Ajustes). El selector primer nombre / nombre completo ahora se aplica al nombre detectado y lo dice.

v0.5.5 (DEV): la tarjeta «Lead nuevo» aparece desde que el chat llega (antes solo a los 10 min), con la cuenta regresiva y los botones «Insertar saludo» y «Copiar saludo». El contador del botón AHT cuenta los leads pendientes desde el primer momento; el parpadeo y el aviso en la lista de chats siguen empezando a los 10 min (por vencer) y a los 15 min (vencido).
