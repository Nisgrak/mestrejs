# Auditoría de uso de MestreJS

## Criterio

Una persona que ensaya necesita seguir el pulso y desplazarse sin alterar el ritmo. Quien escribe necesita localizar cada golpe, distinguir la sección que está editando de la canción completa y saber qué va a perder al borrar. La revisión cubre el código de las pantallas y pruebas automatizadas. Las prioridades expresan el impacto estimado en esas tareas, sin datos de analítica ni entrevistas.

## Hallazgos y cambios

| Prioridad | Situación observada | Cambio aplicado |
| --- | --- | --- |
| Alta | Al leer, un toque durante el ensayo podía cambiar un golpe. | Leer oculta los campos y las herramientas del instrumento. Bloquea los cambios por toque, pulsación larga y menú contextual en las notas. Editar permite volver a escribir. |
| Alta | En tableta vertical coincidían controles de móvil y escritorio. A 768 px la columna lateral dejaba poco espacio para los instrumentos. | Se utiliza una sola barra y una columna hasta 1023 px y en dispositivos táctiles. El panel lateral se reserva para el uso horizontal en móvil. |
| Alta | Los grupos de cuatro casillas ocupaban 196 px incluso con espacio libre. En 6/8 un grupo podía superar el ancho disponible. | En vertical, la escritura aprovecha el ancho disponible y la lectura en 4/4 agrupa los tiempos de dos en dos. Se separan las filas con una línea discontinua. |
| Alta | La numeración del pulso volvía al primero en cada grupo. | El conteo avanza por grupo y distingue los dos pulsos de cada grupo en 6/8. |
| Alta | Quitar una fila con contenido borraba golpes y manos de inmediato. | Se pide confirmación si hay golpes. Una fila vacía se puede quitar directamente. |
| Media | La subdivisión dependía de conocer un gesto oculto. Las casillas ordinarias eran inaccesibles desde el teclado. | Se indica el gesto en el editor vertical. Enter o espacio cambia el golpe y S subdivide la casilla enfocada. |
| Media | El título y el tempo quedaban ocultos en vertical y el botón flotante de contacto podía tapar notas. | Nombre y BPM abren la configuración. Compartir y conteo se encuentran en Más acciones. Contacto pasa a la cabecera. |
| Media | Era necesario recorrer la lista para encontrar una partitura o llegar a Crear. | Búsqueda por nombre en partituras, páginas y repertorio compartido. Crear queda al principio de las listas privadas. |
| Media | El navegador tenía el zoom desactivado y algunos formularios dependían del texto de ejemplo. | Se habilita el zoom, se amplían los campos en móvil y se añaden etiquetas visibles para contacto y contraseñas. |

## Decisiones y límites

- Se mantiene la edición al abrir para conservar el acceso inmediato a la escritura. Leer afecta a la sección visible y se mantiene al cambiar de sección. Los menús de la canción siguen disponibles. No constituye un permiso de solo lectura.
- El botón de la barra reproduce la composición. El de la sección permite ensayarla por separado. La vista horizontal conserva el desplazamiento sincronizado entre instrumentos.
- Los grupos personalizados con muchas notas y las subdivisiones de cuatro golpes pueden dejar objetivos pequeños. La ampliación del navegador ayuda en estos casos. Conviene probar un editor ampliado de subdivisiones con músicos antes de decidir si compensa añadir otro paso.
- La reordenación sigue dependiendo de arrastrar. Para completar la navegación por teclado conviene incorporar acciones de subir y bajar y revisar el orden de foco con lectores de pantalla.

## Validación pendiente con personas

1. En un teléfono físico, abrir una canción compartida, activar Leer, reproducir dos secciones y girar el dispositivo. Verificar que se puede seguir el pulso sin perder el punto de lectura.
2. Escribir un patrón en 6/8, subdividirlo, asignar manos, cancelar el borrado de la fila y guardar una copia. Registrar los toques involuntarios y dónde se necesita ayuda.
3. Con una cuenta de prueba, crear una página protegida, buscar una partitura y compartirla. Revisar la experiencia con teclado virtual, VoiceOver y TalkBack.
