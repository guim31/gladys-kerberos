# Kerberos.io

Lleva a Gladys las cámaras vigiladas por [Kerberos.io Agent](https://kerberos.io/) (videovigilancia
libre, un agente por cámara): su imagen, el movimiento que graban, si la cámara está en línea, la
última grabación y cuántas se conservan. Una nueva grabación por movimiento inicia escenas, con la
imagen del momento, que una escena puede enviarle. Las escenas también pueden grabar un clip y, si
usted lo permite, desactivar y volver a activar las grabaciones por movimiento de una cámara.

Probada con un Kerberos.io Agent real en Docker (v3.16.1) y una cámara de red simulada, todavía no en
una instalación en servicio: sus comentarios son bienvenidos en
[GitHub](https://github.com/guim31/gladys-kerberos/issues) o en el foro de Gladys.

## Lo que necesita

- Gladys 5.1 o posterior.
- Uno o varios Kerberos.io Agent (Docker, Raspberry Pi, Linux), accesibles desde Gladys en su puerto
  web. Sin cuenta de Kerberos Hub: todo pasa por la API local de cada agente.
- El inicio de sesión de los agentes: `AGENT_USERNAME` y `AGENT_PASSWORD`, `root` / `root` por
  defecto.
- Una **zona de movimiento** dibujada en cada agente (Settings → Conditions → Region Of Interest):
  sin ella, Kerberos no detecta movimiento y no graba nada.

## Instalación

1. En Gladys, abra **Integraciones**, busque **Kerberos.io** e instálela.
2. En su pestaña **Configuración**, rellene:
   - **Direcciones de los agentes**: la dirección de cada agente, separadas por comas, p. ej.
     `192.168.1.20:8080, 192.168.1.20:8081`. Sin puerto, se usa el 80; añada `https://` detrás de
     un proxy inverso. Cada dirección se convierte en un dispositivo de Gladys: cambiarla después
     crea un dispositivo nuevo.
   - **Usuario** y **Contraseña**: los mismos para todos los agentes (`root` y una contraseña vacía
     equivalen a los valores por defecto de Kerberos).
   - **Comprobación de movimiento**: con qué frecuencia se lee cada agente (5, 10 o 30 segundos, 5
     por defecto).
   - **Actualización de imágenes**: con qué frecuencia se envía la imagen de cada cámara a Gladys (de
     30 segundos a 15 minutos, 1 minuto por defecto, o solo con movimiento). Una nueva grabación
     también envía una al instante.
   - **Duración del movimiento**: cuánto tiempo permanece a 1 la función **Movimiento** tras una
     nueva grabación (de 30 segundos a 5 minutos, 1 minuto por defecto).
   - **Permitir desactivar las grabaciones**: desactivado por defecto. Activado, la función
     **Grabación por movimiento** se convierte en un interruptor, y la acción de escena y el botón
     del widget funcionan. Para una cámara ya añadida, haga clic en **Actualizar** en la pestaña
     **Descubrir**.
   - **Idioma de los nombres**: el idioma de los nombres dados a las funciones al añadir una cámara.
3. Guarde y abra la pestaña **Descubrir**: un dispositivo por agente, con el nombre de Kerberos.
   Añada los que desee.
4. **Comprobar los agentes** muestra lo que lee la integración: versión, cámara en línea,
   grabaciones, para cada agente. El mensaje aparece en rojo si uno de ellos falla.

## Los dispositivos de Gladys

Cada agente Kerberos se convierte en una cámara de Gladys con:

| Función                      | Qué es                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| **Imagen**                   | La imagen de la cámara, enviada al ritmo elegido y al instante con movimiento.                  |
| **Movimiento**               | 1 cuando el agente inicia una nueva grabación por movimiento, vuelve a 0 tras la duración.      |
| **Última grabación**         | Fecha y hora de la última grabación.                                                            |
| **Grabaciones**              | Cuántas grabaciones conserva el agente.                                                         |
| **Grabación por movimiento** | 1 cuando el agente graba con movimiento. Solo lectura, salvo si se permite en la configuración. |

Kerberos lista una grabación en cuanto empieza (menos de un segundo después de la primera imagen en
movimiento, comprobado en un agente real): la integración lee esta lista y toma cada nueva grabación
como un movimiento. Un clip grabado a petición (acción de escena, widget) no es un movimiento. En
modo **grabación continua**, cada grabación es un tramo de tiempo: **Movimiento** se queda entonces
en 0.

Si el agente responde y recibe la imagen de su cámara se ve en la insignia del dispositivo:
**local** cuando todo va bien, con un punto naranja cuando el agente responde pero la cámara ya no
envía nada, **inaccesible** cuando el agente no responde.

## Widget del panel

**Cámara Kerberos** muestra la imagen de una cámara, si está en línea, el movimiento, la última
grabación y si graba con movimiento, y dos botones: **Grabar** y **Nueva imagen**. Con **Permitir
desactivar las grabaciones**, un tercer botón desactiva las grabaciones por movimiento (tras una
confirmación) o las vuelve a activar. **Mostrar los botones** permite ocultarlos.

## Escenas

### Disparadores

- **Kerberos: movimiento detectado**: un agente inicia una nueva grabación por movimiento. Filtro: la
  cámara (vacío = todas). Variables: el nombre de la cámara y la hora de la grabación. La imagen del
  momento se envía primero a Gladys.
- **Kerberos: cámara sin conexión**: desde hace 30 segundos, un agente no tiene imagen de su cámara,
  o el propio agente deja de responder. Una vez por pérdida.

### Acciones

- **Kerberos: grabar un clip**: inicia ahora una grabación en una cámara (de la duración ajustada en
  el agente). No cuenta como movimiento.
- **Kerberos: grabaciones por movimiento**: activa o desactiva las grabaciones por movimiento de una
  cámara, o de todas las añadidas en Gladys si la cámara se deja vacía. Requiere **Permitir
  desactivar las grabaciones**. Salida: cuántas cámaras se modificaron. El agente reinicia su captura
  unos segundos.

La acción **Enviar una imagen de cámara** del núcleo envía la última imagen de una cámara: justo
después de **Kerberos: movimiento detectado**, es la imagen de ese momento.

### Ideas de escenas

- **Intrusión**: **Kerberos: movimiento detectado** en la cámara «Jardín», cuando no hay nadie en
  casa → **Enviar una imagen de cámara** de esa cámara a su teléfono.
- **Puerta abierta**: un sensor de apertura se abre → **Kerberos: grabar un clip** en la cámara de la
  entrada.
- **Privacidad en casa**: cuando alguien vuelve, **Kerberos: grabaciones por movimiento**,
  Desactivar, en las cámaras interiores; Activar cuando todos se van.
- **Cámara perdida**: **Kerberos: cámara sin conexión** → enviar un mensaje con el nombre de la
  cámara.

## Solución de problemas

- **«Ningún agente Kerberos responde»**: abra `http://<dirección>` en un navegador: debería aparecer
  la página de inicio de sesión del agente. Compruebe el puerto publicado por Docker y que ningún
  cortafuegos bloquee Gladys.
- **«El agente Kerberos rechaza el usuario o la contraseña»**: son `AGENT_USERNAME` y
  `AGENT_PASSWORD` del agente (`root` / `root` por defecto), los mismos para todos los agentes.
- **El movimiento se queda en 0**: dibuje una zona de movimiento en el agente y compruebe que graba
  con movimiento (no en continuo). Con cada movimiento aparece una nueva grabación en el panel del
  agente.
- **«El agente mantuvo su ajuste»**: la grabación está fijada por `AGENT_CAPTURE_RECORDING` en el
  entorno del agente (Docker Compose): elimine la variable para controlarla desde Gladys.
- **Sin imagen en Gladys**: Gladys rechaza una imagen de más de 150 KB; reduzca el ancho base del
  agente (ajustes de su cámara, 640 píxeles por defecto).
- **Más detalles**: los registros de la integración (Integraciones → Kerberos.io → Registros); ponga
  `LOG_LEVEL` en `debug` para ver cada petición.

## Límites

- Sin vídeo en directo: Gladys muestra imágenes, enviadas al ritmo elegido (Gladys conserva 12
  imágenes por minuto y cámara como máximo). El directo se ve en Kerberos.
- El movimiento se lee de las grabaciones, cada pocos segundos: con las grabaciones desactivadas, no
  se ve ningún movimiento; un movimiento durante una grabación en curso la prolonga y no inicia nada
  nuevo.
- Un único inicio de sesión para todos los agentes. Kerberos Hub, Factory, ONVIF (PTZ, entradas,
  salidas) y las propias grabaciones no están cubiertos.
- Desactivar las grabaciones reescribe toda la configuración del agente, como hace su propia
  interfaz web.
- Probada con Kerberos.io Agent v3.16.1 en Docker y una cámara simulada, sin una instalación real:
  sus comentarios son bienvenidos.

Esta integración no está afiliada a Kerberos.io.
